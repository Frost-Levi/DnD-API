import { Injectable, signal } from '@angular/core';
import { collection, persistentLocalCache, initializeFirestore, getDocs, getDocsFromCache, query, where, setDoc, updateDoc, deleteDoc, doc, serverTimestamp, Timestamp, getFirestore } from 'firebase/firestore';
import { environment } from '../../environments/environment';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { getApp, getApps, initializeApp } from 'firebase/app';

export interface SessionItem {
  id: string;
  name: string;
  date: Timestamp;
  notes: string;
  links: SessionLink[];
  encounters: Encounter[];
  npcs: NPC[];
  quests: Quest[];
  checklist: ChecklistItem[];
}

export interface SessionLink {
  id: string;
  title: string;
  path: string;
  addedAt: Timestamp;
  notes: string;
}

export interface Encounter {
  id: string;
  name: string;
  notes: string;
  createdAt: Timestamp;
}

export interface NPC {
  id: string;
  name: string;
  description: string;
  notes: string;
  createdAt: Timestamp;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  status: 'active' | 'completed' | 'abandoned';
  createdAt: Timestamp;
}

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: Timestamp;
}

export interface InitiativeCombatant {
  id: string;
  name: string;
  initiativeRoll: number;
  armorClass?: number;
  hitPoints?: number;
  notes?: string;
  isPlayer: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class SessionPlannerService {
  private readonly firebaseApp = getApps().length ? getApp() : initializeApp(environment.firebase);
  private readonly firestore = this.initializeFirestoreWithCache();
  readonly sessions = signal<SessionItem[]>([]);
  private currentUserId: string | null = null;
  private readonly tempSessionIdMap = new Map<string, string>();
  private readonly pendingCreatesKeyPrefix = 'session-planner-pending-creates-';

  private initializeFirestoreWithCache() {
    try {
      return initializeFirestore(this.firebaseApp, {
        cache: persistentLocalCache()
      } as any);
    } catch (err: any) {
      // If already initialized, just get the instance
      if (err?.code === 'firestore/already-initialized') {
        return getFirestore(this.firebaseApp);
      }
      console.warn('[SessionPlannerService] Failed to initialize Firestore with cache:', err);
      return getFirestore(this.firebaseApp);
    }
  }
  private readonly pendingUpdatesKeyPrefix = 'session-planner-pending-updates-';

  private getFirestoreInstance() {
    return getFirestore(this.firebaseApp);
  }

  private async readSessionsSnapshot(uid: string) {
    const db = this.getFirestoreInstance();
    const sessionsRef = collection(db, 'users', uid, 'sessions');
    const q = query(sessionsRef);

    try {
      return await getDocs(q);
    } catch (error) {
      console.warn('[SessionPlannerService] Live load failed, falling back to cache', error);
      return getDocsFromCache(q);
    }
  }

  private resolveSessionId(sessionId: string): string {
    return this.tempSessionIdMap.get(sessionId) ?? sessionId;
  }

  private getSessionForWrite(sessionId: string): { resolvedSessionId: string; session: SessionItem | undefined } {
    const resolvedSessionId = this.resolveSessionId(sessionId);
    const allSessions = this.sessions();
    const session = allSessions.find(s => s.id === sessionId) ?? allSessions.find(s => s.id === resolvedSessionId);
    return { resolvedSessionId, session };
  }

  private getPendingCreatesKey(uid: string): string {
    return `${this.pendingCreatesKeyPrefix}${uid}`;
  }

  private serializeSession(session: SessionItem): any {
    return {
      ...session,
      date: session.date.toMillis(),
      links: session.links.map(l => ({ ...l, addedAt: l.addedAt.toMillis() })),
      encounters: session.encounters.map(e => ({ ...e, createdAt: e.createdAt.toMillis() })),
      npcs: session.npcs.map(n => ({ ...n, createdAt: n.createdAt.toMillis() })),
      quests: session.quests.map(q => ({ ...q, createdAt: q.createdAt.toMillis() })),
      checklist: session.checklist.map(c => ({ ...c, createdAt: c.createdAt.toMillis() }))
    };
  }

  private deserializeSession(data: any): SessionItem {
    return {
      ...data,
      date: Timestamp.fromMillis(data.date),
      links: (data.links || []).map((l: any) => ({ ...l, addedAt: Timestamp.fromMillis(l.addedAt) })),
      encounters: (data.encounters || []).map((e: any) => ({ ...e, createdAt: Timestamp.fromMillis(e.createdAt) })),
      npcs: (data.npcs || []).map((n: any) => ({ ...n, createdAt: Timestamp.fromMillis(n.createdAt) })),
      quests: (data.quests || []).map((q: any) => ({ ...q, createdAt: Timestamp.fromMillis(q.createdAt) })),
      checklist: (data.checklist || []).map((c: any) => ({ ...c, createdAt: Timestamp.fromMillis(c.createdAt) }))
    };
  }

  private getPendingCreates(uid: string): SessionItem[] {
    try {
      const key = this.getPendingCreatesKey(uid);
      const raw = localStorage.getItem(key);
      console.log('[SessionPlannerService] getPendingCreates: key=', key, 'found=', !!raw);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      console.log('[SessionPlannerService] getPendingCreates: parsed count=', parsed.length);
      const deserialized = parsed.map((data: any) => {
        const result = this.deserializeSession(data);
        console.log('[SessionPlannerService] deserialized session:', result.name);
        return result;
      });
      return deserialized;
    } catch (err) {
      console.error('[SessionPlannerService] getPendingCreates error:', err);
      return [];
    }
  }

  private setPendingCreates(uid: string, items: SessionItem[]) {
    try {
      const serialized = items.map(item => this.serializeSession(item));
      localStorage.setItem(this.getPendingCreatesKey(uid), JSON.stringify(serialized));
    } catch {
      // ignore storage errors
    }
  }

  private upsertPendingCreate(uid: string, session: SessionItem) {
    const pending = this.getPendingCreates(uid);
    const idx = pending.findIndex(p => p.id === session.id);
    if (idx === -1) {
      pending.push(session);
    } else {
      pending[idx] = session;
    }
    this.setPendingCreates(uid, pending);
  }

  private hydratePendingState(uid: string, sessions: SessionItem[]): SessionItem[] {
    const sessionMap = new Map(sessions.map(session => [session.id, session]));

    const pendingCreates = this.getPendingCreates(uid);
    console.log('[SessionPlannerService] hydratePendingState: pendingCreates count =', pendingCreates.length);
    
    for (const pendingSession of pendingCreates) {
      sessionMap.set(pendingSession.id, this.deserializeSession(pendingSession));
    }

    for (const [sessionId, updates] of this.getPendingUpdates(uid)) {
      const existingSession = sessionMap.get(sessionId);
      if (!existingSession) {
        continue;
      }

      sessionMap.set(sessionId, {
        ...existingSession,
        ...updates,
        id: existingSession.id,
      });
    }

    const result = [...sessionMap.values()].sort((left, right) => right.date.toMillis() - left.date.toMillis());
    console.log('[SessionPlannerService] hydratePendingState: final count =', result.length);
    return result;
  }

  private removePendingCreate(uid: string, sessionId: string) {
    const pending = this.getPendingCreates(uid).filter(p => p.id !== sessionId);
    this.setPendingCreates(uid, pending);
  }

  private async flushPendingCreates(uid: string): Promise<void> {
    const pending = this.getPendingCreates(uid);
    if (pending.length === 0) return;

    console.log('[SessionPlannerService] Flushing pending creates:', pending.length);
    const db = this.getFirestoreInstance();
    for (const pendingSession of pending) {
      try {
        const docRef = doc(db, 'users', uid, 'sessions', pendingSession.id);
        await setDoc(docRef, {
          name: pendingSession.name,
          date: pendingSession.date,
          notes: pendingSession.notes,
          links: pendingSession.links,
          encounters: pendingSession.encounters,
          npcs: pendingSession.npcs,
          quests: pendingSession.quests,
          checklist: pendingSession.checklist
        });
        this.removePendingCreate(uid, pendingSession.id);
        console.log('[SessionPlannerService] Flushed pending session:', pendingSession.id);
      } catch (err) {
        console.error('[SessionPlannerService] Failed to flush pending session:', pendingSession.id, err);
      }
    }
  }

  // Pending updates management (for nested item changes like links, encounters, etc.)
  private getPendingUpdatesKey(uid: string): string {
    return `${this.pendingUpdatesKeyPrefix}${uid}`;
  }

  private getPendingUpdates(uid: string): Map<string, Partial<SessionItem>> {
    try {
      const raw = localStorage.getItem(this.getPendingUpdatesKey(uid));
      if (!raw) return new Map();
      const obj = JSON.parse(raw);
      const map = new Map<string, Partial<SessionItem>>();
      for (const [sessionId, updateData] of Object.entries(obj)) {
        const deserialized: Partial<SessionItem> = {};
        const update = updateData as any;
        if (update.date !== undefined) deserialized.date = Timestamp.fromMillis(update.date);
        if (update.links) deserialized.links = update.links.map((l: any) => ({
          ...l,
          addedAt: Timestamp.fromMillis(l.addedAt)
        }));
        if (update.encounters) deserialized.encounters = update.encounters.map((e: any) => ({
          ...e,
          createdAt: Timestamp.fromMillis(e.createdAt)
        }));
        if (update.npcs) deserialized.npcs = update.npcs.map((n: any) => ({
          ...n,
          createdAt: Timestamp.fromMillis(n.createdAt)
        }));
        if (update.quests) deserialized.quests = update.quests.map((q: any) => ({
          ...q,
          createdAt: Timestamp.fromMillis(q.createdAt)
        }));
        if (update.checklist) deserialized.checklist = update.checklist.map((c: any) => ({
          ...c,
          createdAt: Timestamp.fromMillis(c.createdAt)
        }));
        if (update.notes !== undefined) deserialized.notes = update.notes;
        if (update.name !== undefined) deserialized.name = update.name;
        map.set(sessionId, deserialized);
      }
      return map;
    } catch {
      return new Map();
    }
  }

  private setPendingUpdates(uid: string, map: Map<string, Partial<SessionItem>>) {
    try {
      const obj: any = {};
      for (const [sessionId, updates] of map.entries()) {
        const serialized: any = {};
        if (updates.date) serialized.date = updates.date.toMillis();
        if (updates.name !== undefined) serialized.name = updates.name;
        if (updates.notes !== undefined) serialized.notes = updates.notes;
        if (updates.links) serialized.links = updates.links.map(l => ({
          ...l,
          addedAt: l.addedAt.toMillis()
        }));
        if (updates.encounters) serialized.encounters = updates.encounters.map(e => ({
          ...e,
          createdAt: e.createdAt.toMillis()
        }));
        if (updates.npcs) serialized.npcs = updates.npcs.map(n => ({
          ...n,
          createdAt: n.createdAt.toMillis()
        }));
        if (updates.quests) serialized.quests = updates.quests.map(q => ({
          ...q,
          createdAt: q.createdAt.toMillis()
        }));
        if (updates.checklist) serialized.checklist = updates.checklist.map(c => ({
          ...c,
          createdAt: c.createdAt.toMillis()
        }));
        obj[sessionId] = serialized;
      }
      localStorage.setItem(this.getPendingUpdatesKey(uid), JSON.stringify(obj));
    } catch {
      // ignore storage errors
    }
  }

  private upsertPendingUpdate(uid: string, sessionId: string, updates: Partial<SessionItem>) {
    const pending = this.getPendingUpdates(uid);
    const existing = pending.get(sessionId) || {};
    pending.set(sessionId, { ...existing, ...updates });
    this.setPendingUpdates(uid, pending);
  }

  private removePendingUpdate(uid: string, sessionId: string) {
    const pending = this.getPendingUpdates(uid);
    pending.delete(sessionId);
    this.setPendingUpdates(uid, pending);
  }

  private async flushPendingUpdates(uid: string): Promise<void> {
    const pending = this.getPendingUpdates(uid);
    if (pending.size === 0) return;

    console.log('[SessionPlannerService] Flushing pending updates:', pending.size);
    const db = this.getFirestoreInstance();
    for (const [sessionId, updates] of pending.entries()) {
      try {
        const docRef = doc(db, 'users', uid, 'sessions', sessionId);
        await updateDoc(docRef, updates);
        this.removePendingUpdate(uid, sessionId);
        console.log('[SessionPlannerService] Flushed pending update for:', sessionId);
      } catch (err) {
        console.error('[SessionPlannerService] Failed to flush pending update:', sessionId, err);
      }
    }
  }

  constructor() {
    try {
      const auth = getAuth(this.firebaseApp);
      onAuthStateChanged(auth, (user) => {
        console.log('[SessionPlannerService] onAuthStateChanged fired, user=', user?.uid || 'null');
        if (user) {
          this.currentUserId = user.uid;
          console.log('[SessionPlannerService] User logged in:', user.uid);
          console.log('[SessionPlannerService] Calling loadSessions immediately');
          this.loadSessions(user.uid);
          console.log('[SessionPlannerService] Setting up Promise for flush + reload');
          Promise.all([
            this.flushPendingCreates(user.uid),
            this.flushPendingUpdates(user.uid)
          ]).then(() => {
            console.log('[SessionPlannerService] Flushing completed, calling loadSessions again');
            this.loadSessions(user.uid);
          }).catch(err => {
            console.error('[SessionPlannerService] flushPending* failed', err);
          });
        } else {
          console.log('[SessionPlannerService] User logged out');
          this.currentUserId = null;
          this.sessions.set([]);
        }
      });
    } catch (e) {
      console.warn('[SessionPlannerService] Firebase not configured');
    }
  }

  async loadSessions(uid: string): Promise<void> {
    try {
      console.log('[SessionPlannerService] loadSessions called for uid:', uid);

      // First try cache read to populate UI quickly
      try {
        const db = this.getFirestoreInstance();
        const sessionsRef = collection(db, 'users', uid, 'sessions');
        const q = query(sessionsRef);
        console.log('[SessionPlannerService] Attempting cache read for sessions for', uid);
        const cacheSnap = await getDocsFromCache(q);
        if (cacheSnap && cacheSnap.docs.length > 0) {
          console.log('[SessionPlannerService] Cache snapshot returned', cacheSnap.docs.length, 'docs');
          const cacheSessions = cacheSnap.docs.map(d => {
            const data = d.data();
            const session: SessionItem = {
              id: d.id,
              name: data['name'] || '',
              date: data['date'] instanceof Timestamp ? data['date'] : Timestamp.now(),
              notes: data['notes'] || '',
              links: (data['links'] || []).map((l: any) => ({
                id: l.id || '',
                title: l.title || '',
                path: l.path || '',
                addedAt: l.addedAt instanceof Timestamp ? l.addedAt : Timestamp.now(),
                notes: l.notes || ''
              })),
              encounters: (data['encounters'] || []).map((e: any) => ({
                id: e.id || '',
                name: e.name || '',
                notes: e.notes || '',
                createdAt: e.createdAt instanceof Timestamp ? e.createdAt : Timestamp.now()
              })),
              npcs: (data['npcs'] || []).map((n: any) => ({
                id: n.id || '',
                name: n.name || '',
                description: n.description || '',
                notes: n.notes || '',
                createdAt: n.createdAt instanceof Timestamp ? n.createdAt : Timestamp.now()
              })),
              quests: (data['quests'] || []).map((q2: any) => ({
                id: q2.id || '',
                title: q2.title || '',
                description: q2.description || '',
                status: q2.status || 'active',
                createdAt: q2.createdAt instanceof Timestamp ? q2.createdAt : Timestamp.now()
              })),
              checklist: (data['checklist'] || []).map((c: any) => ({
                id: c.id || '',
                text: c.text || '',
                completed: c.completed || false,
                createdAt: c.createdAt instanceof Timestamp ? c.createdAt : Timestamp.now()
              }))
            };
            return session;
          });
          const hydratedCache = this.hydratePendingState(uid, cacheSessions);
          this.sessions.set(hydratedCache);
          console.log('[SessionPlannerService] Populated sessions from cache with', hydratedCache.length, 'items');
        }
      } catch (cacheErr) {
        console.debug('[SessionPlannerService] Cache read failed or empty', String(cacheErr));
      }

      const snap = await this.readSessionsSnapshot(uid);
      console.log('[SessionPlannerService] readSessionsSnapshot returned', snap.docs.length, 'docs');

      const sessions = snap.docs.map(d => {
        const data = d.data();
        // Ensure Timestamps are properly preserved
        const session: SessionItem = {
          id: d.id,
          name: data['name'] || '',
          date: data['date'] instanceof Timestamp ? data['date'] : Timestamp.now(),
          notes: data['notes'] || '',
          links: (data['links'] || []).map((l: any) => ({
            id: l.id || '',
            title: l.title || '',
            path: l.path || '',
            addedAt: l.addedAt instanceof Timestamp ? l.addedAt : Timestamp.now(),
            notes: l.notes || ''
          })),
          encounters: (data['encounters'] || []).map((e: any) => ({
            id: e.id || '',
            name: e.name || '',
            notes: e.notes || '',
            createdAt: e.createdAt instanceof Timestamp ? e.createdAt : Timestamp.now()
          })),
          npcs: (data['npcs'] || []).map((n: any) => ({
            id: n.id || '',
            name: n.name || '',
            description: n.description || '',
            notes: n.notes || '',
            createdAt: n.createdAt instanceof Timestamp ? n.createdAt : Timestamp.now()
          })),
          quests: (data['quests'] || []).map((q: any) => ({
            id: q.id || '',
            title: q.title || '',
            description: q.description || '',
            status: q.status || 'active',
            createdAt: q.createdAt instanceof Timestamp ? q.createdAt : Timestamp.now()
          })),
          checklist: (data['checklist'] || []).map((c: any) => ({
            id: c.id || '',
            text: c.text || '',
            completed: c.completed || false,
            createdAt: c.createdAt instanceof Timestamp ? c.createdAt : Timestamp.now()
          }))
        };
        return session;
      });
      const hydratedSessions = this.hydratePendingState(uid, sessions);
      this.sessions.set(hydratedSessions);
      console.log('[SessionPlannerService] Loaded sessions:', sessions.length, ', hydrated count:', hydratedSessions.length);
    } catch (err) {
      console.error('[SessionPlannerService] Failed to load sessions', err);
      const hydratedSessions = this.hydratePendingState(uid, []);
      this.sessions.set(hydratedSessions);
      console.log('[SessionPlannerService] After hydration on error:', hydratedSessions.length);
    }
  }

  async createSession(name: string): Promise<SessionItem> {
    if (!this.currentUserId) {
      console.error('[SessionPlannerService] createSession aborted: no currentUserId');
      throw new Error('User not logged in');
    }

    console.log('[SessionPlannerService] createSession start, user=', this.currentUserId, 'name=', name);
    const uid = this.currentUserId;
    const sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const createdSession: SessionItem = {
      id: sessionId,
      name,
      date: Timestamp.now(),
      notes: '',
      links: [],
      encounters: [],
      npcs: [],
      quests: [],
      checklist: []
    };

    // Optimistic local update so UI closes immediately
    const currentSessions = this.sessions();
    this.sessions.set([...currentSessions, createdSession]);
    this.upsertPendingCreate(uid, createdSession);
    console.log('[SessionPlannerService] createSession returning optimistic session', createdSession.id);

    // Fire-and-forget server sync
    (async () => {
      const db = this.getFirestoreInstance();
      const docRef = doc(db, 'users', uid, 'sessions', sessionId);
      const remotePayload: Partial<SessionItem> = {
        name,
        date: Timestamp.now(),
        notes: '',
        links: [],
        encounters: [],
        npcs: [],
        quests: [],
        checklist: []
      };

      let success = false;
      const maxAttempts = 5;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          await setDoc(docRef, remotePayload);
          success = true;
          console.log('[SessionPlannerService] setDoc succeeded:', sessionId, 'attempt=', attempt);
          break;
        } catch (writeErr) {
          console.error('[SessionPlannerService] setDoc failed', { sessionId, attempt, writeErr });
          const backoffMs = 1000 * Math.pow(2, attempt - 1);
          await new Promise(resolve => setTimeout(resolve, backoffMs));
        }
      }

      if (!success) {
        console.error('[SessionPlannerService] Failed to persist session after retries:', sessionId);
        return;
      }

      this.removePendingCreate(uid, sessionId);

      try {
        this.loadSessions(uid).catch(e => console.error('[SessionPlannerService] background loadSessions failed', e));
      } catch (postSyncErr) {
        console.error('[SessionPlannerService] post-persist sync failed', postSyncErr);
      }
    })();

    return createdSession;
  }

  async updateSession(sessionId: string, updates: Partial<SessionItem>): Promise<void> {
    if (!this.currentUserId) throw new Error('User not logged in');

    const resolvedSessionId = this.resolveSessionId(sessionId);
    const uid = this.currentUserId;

    // Get current session from local state to ensure complete data
    const currentSession = this.sessions().find(s => s.id === resolvedSessionId);
    if (!currentSession) {
      console.error('[SessionPlannerService] updateSession: Session not found in local state:', resolvedSessionId);
      return;
    }

    // Check if this session is in the pending-creates queue (not yet created in Firestore)
    const pendingCreates = this.getPendingCreates(uid);
    const pendingIdx = pendingCreates.findIndex(p => p.id === resolvedSessionId);
    if (pendingIdx !== -1) {
      // Session is still in pending-creates, just update the local copy in the queue
      console.log('[SessionPlannerService] Updating pending session in queue:', resolvedSessionId);
      const updatedSession = { ...currentSession, ...updates };
      pendingCreates[pendingIdx] = updatedSession;
      this.setPendingCreates(uid, pendingCreates);
      return; // Don't attempt Firestore write yet
    }

    // Session already exists in Firestore, proceed with update
    const db = this.getFirestoreInstance();
    const docRef = doc(db, 'users', uid, 'sessions', resolvedSessionId);

    // Merge updates with current session to create complete merged document
    const mergedData: SessionItem = {
      ...currentSession,
      ...updates
    };

    console.log('[SessionPlannerService] updateSession called for:', resolvedSessionId, 'with updates:', Object.keys(updates));

    // Try initial write using setDoc with merge: true (creates if not exists, merges if does)
    let success = false;
    const writeToFirestore = async (): Promise<void> => {
      try {
        await setDoc(docRef, mergedData, { merge: true });
        this.removePendingUpdate(uid, resolvedSessionId);
        console.log('[SessionPlannerService] Updated session successfully:', resolvedSessionId);
        success = true;

        // Reload sessions in background to keep local signal in sync
        this.loadSessions(uid).catch(err => {
          console.error('[SessionPlannerService] Failed to reload sessions after update', err);
        });
      } catch (err) {
        console.warn('[SessionPlannerService] setDoc write failed:', (err as any).message);
        throw err;
      }
    };

    try {
      await writeToFirestore();
      return; // Exit early if successful
    } catch (initialErr) {
      console.warn('[SessionPlannerService] Initial write attempt failed');
    }

    // If we get here, write attempt failed. Queue for later retry with background retries
    this.upsertPendingUpdate(uid, resolvedSessionId, updates);
    console.log('[SessionPlannerService] Queued update for later flush:', resolvedSessionId);

    // Background retries with exponential backoff
    const retryBackgroundUpdates = async (attempts = 0): Promise<void> => {
      const maxAttempts = 5;
      const baseDelay = 1000;
      
      if (attempts >= maxAttempts) {
        console.log('[SessionPlannerService] Background retries exhausted for:', resolvedSessionId);
        return;
      }

      const delay = baseDelay * Math.pow(2, attempts);
      await new Promise(resolve => setTimeout(resolve, delay));
      
      try {
        await writeToFirestore();
      } catch (err) {
        console.warn(`[SessionPlannerService] Background retry ${attempts + 1} failed:`, (err as any).message);
        return retryBackgroundUpdates(attempts + 1);
      }
    };

    // Fire background retries without blocking
    retryBackgroundUpdates().catch(err => {
      console.error('[SessionPlannerService] Background retry function failed:', err);
    });
  }

  async deleteSession(sessionId: string): Promise<void> {
    if (!this.currentUserId) throw new Error('User not logged in');
    const resolvedSessionId = this.resolveSessionId(sessionId);
    const uid = this.currentUserId;

    // Remove locally first so the UI updates immediately.
    this.sessions.set(this.sessions().filter(session => session.id !== resolvedSessionId));
    this.tempSessionIdMap.delete(sessionId);
    this.tempSessionIdMap.delete(resolvedSessionId);

    // Clean up any pending local state for this session.
    this.removePendingCreate(uid, resolvedSessionId);
    this.removePendingUpdate(uid, resolvedSessionId);

    const pendingCreates = this.getPendingCreates(uid);
    const pendingCreateExists = pendingCreates.some(session => session.id === resolvedSessionId);

    if (pendingCreateExists) {
      console.log('[SessionPlannerService] Deleted pending session locally:', resolvedSessionId);
      return;
    }
    
    try {
      const db = this.getFirestoreInstance();
      const docRef = doc(db, 'users', uid, 'sessions', resolvedSessionId);
      await deleteDoc(docRef);
      console.log('[SessionPlannerService] Deleted session:', resolvedSessionId);
    } catch (err) {
      console.error('[SessionPlannerService] Failed to delete session', err);
      // Restore from the server/cache snapshot if the delete fails.
      await this.loadSessions(uid);
      throw err;
    }
  }

  async addLink(sessionId: string, title: string, path: string, notes: string = ''): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    const link: SessionLink = {
      id: 'link-' + Date.now(),
      title,
      path,
      addedAt: Timestamp.now(),
      notes
    };
    
    // Optimistic local update - immediate
    session.links.push(link);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Added link optimistically:', link.id);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { links: session.links }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync link:', err);
    });
  }

  async deleteLink(sessionId: string, linkId: string): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    // Optimistic local update - immediate
    session.links = session.links.filter(l => l.id !== linkId);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Deleted link optimistically:', linkId);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { links: session.links }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync deletion:', err);
    });
  }

  async updateLink(sessionId: string, linkId: string, updates: Partial<SessionLink>): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    const link = session.links.find(l => l.id === linkId);
    if (!link) throw new Error('Link not found');

    Object.assign(link, updates, { id: link.id });
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Updated link optimistically:', linkId);

    this.updateSession(resolvedSessionId, { links: session.links }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync link update:', err);
    });
  }

  async addEncounter(sessionId: string, name: string, notes: string = ''): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    const encounter: Encounter = {
      id: 'enc-' + Date.now(),
      name,
      notes,
      createdAt: Timestamp.now()
    };
    
    // Optimistic local update - immediate
    session.encounters.push(encounter);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Added encounter optimistically:', encounter.id);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { encounters: session.encounters }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync encounter:', err);
    });
  }

  async deleteEncounter(sessionId: string, encounterId: string): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    // Optimistic local update - immediate
    session.encounters = session.encounters.filter(e => e.id !== encounterId);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Deleted encounter optimistically:', encounterId);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { encounters: session.encounters }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync deletion:', err);
    });
  }

  async updateEncounter(sessionId: string, encounterId: string, updates: Partial<Encounter>): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    const encounter = session.encounters.find(e => e.id === encounterId);
    if (!encounter) throw new Error('Encounter not found');

    Object.assign(encounter, updates, { id: encounter.id });
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Updated encounter optimistically:', encounterId);

    this.updateSession(resolvedSessionId, { encounters: session.encounters }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync encounter update:', err);
    });
  }

  // NPC methods
  async addNPC(sessionId: string, name: string, description: string = '', notes: string = ''): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    const npc: NPC = {
      id: 'npc-' + Date.now(),
      name,
      description,
      notes,
      createdAt: Timestamp.now()
    };
    
    // Optimistic local update - immediate
    session.npcs.push(npc);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Added NPC optimistically:', npc.id);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { npcs: session.npcs }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync NPC:', err);
    });
  }

  async deleteNPC(sessionId: string, npcId: string): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    // Optimistic local update - immediate
    session.npcs = session.npcs.filter(n => n.id !== npcId);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Deleted NPC optimistically:', npcId);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { npcs: session.npcs }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync deletion:', err);
    });
  }

  async updateNPC(sessionId: string, npcId: string, updates: Partial<NPC>): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    const npc = session.npcs.find(n => n.id === npcId);
    if (!npc) throw new Error('NPC not found');
    
    // Optimistic local update - immediate
    Object.assign(npc, updates);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Updated NPC optimistically:', npcId);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { npcs: session.npcs }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync NPC update:', err);
    });
  }

  // Quest methods
  async addQuest(sessionId: string, title: string, description: string = ''): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    const quest: Quest = {
      id: 'quest-' + Date.now(),
      title,
      description,
      status: 'active',
      createdAt: Timestamp.now()
    };
    
    // Optimistic local update - immediate
    session.quests.push(quest);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Added quest optimistically:', quest.id);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { quests: session.quests }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync quest:', err);
    });
  }

  async deleteQuest(sessionId: string, questId: string): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    // Optimistic local update - immediate
    session.quests = session.quests.filter(q => q.id !== questId);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Deleted quest optimistically:', questId);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { quests: session.quests }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync deletion:', err);
    });
  }

  async updateQuestStatus(sessionId: string, questId: string, status: 'active' | 'completed' | 'abandoned'): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');
    
    const quest = session.quests.find(q => q.id === questId);
    if (!quest) throw new Error('Quest not found');
    
    // Optimistic local update - immediate
    quest.status = status;
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Updated quest status optimistically:', questId, 'to', status);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { quests: session.quests }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync quest status:', err);
    });
  }

  async updateQuest(sessionId: string, questId: string, updates: Partial<Quest>): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    const quest = session.quests.find(q => q.id === questId);
    if (!quest) throw new Error('Quest not found');

    Object.assign(quest, updates, { id: quest.id });
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Updated quest optimistically:', questId);

    this.updateSession(resolvedSessionId, { quests: session.quests }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync quest update:', err);
    });
  }

  // Checklist methods
  async addChecklistItem(sessionId: string, text: string): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    const item: ChecklistItem = {
      id: 'item-' + Date.now(),
      text,
      completed: false,
      createdAt: Timestamp.now()
    };

    // Optimistic local update - immediate
    session.checklist.push(item);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Added checklist item optimistically:', item.id);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { checklist: session.checklist }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync checklist item:', err);
    });
  }

  async deleteChecklistItem(sessionId: string, itemId: string): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    // Optimistic local update - immediate
    session.checklist = session.checklist.filter(i => i.id !== itemId);
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Deleted checklist item optimistically:', itemId);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { checklist: session.checklist }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync deletion:', err);
    });
  }

  async toggleChecklistItem(sessionId: string, itemId: string): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    const item = session.checklist.find(i => i.id === itemId);
    if (!item) throw new Error('Checklist item not found');

    // Optimistic local update - immediate
    item.completed = !item.completed;
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Toggled checklist item optimistically:', itemId);

    // Background sync without blocking
    this.updateSession(resolvedSessionId, { checklist: session.checklist }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync toggle:', err);
    });
  }

  async updateChecklistItem(sessionId: string, itemId: string, updates: Partial<ChecklistItem>): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    const item = session.checklist.find(i => i.id === itemId);
    if (!item) throw new Error('Checklist item not found');

    Object.assign(item, updates, { id: item.id });
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Updated checklist item optimistically:', itemId);

    this.updateSession(resolvedSessionId, { checklist: session.checklist }).catch(err => {
      console.error('[SessionPlannerService] Failed to sync checklist update:', err);
    });
  }

  // Initiative methods
  async addInitiativeCombatant(sessionId: string, combatant: InitiativeCombatant): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    if (!session.encounters) {
      session.encounters = [];
    }

    const initiativeEncounter: any = session.encounters.find(e => e.name === 'INITIATIVE_TRACKER');
    if (!initiativeEncounter) {
      const newInitiative: any = {
        id: 'init-' + Date.now(),
        name: 'INITIATIVE_TRACKER',
        notes: JSON.stringify([combatant]),
        createdAt: Timestamp.now(),
        combatants: [combatant]
      };
      session.encounters.push(newInitiative);
    } else {
      let combatants: InitiativeCombatant[] = [];
      try {
        combatants = JSON.parse(initiativeEncounter.notes || '[]');
      } catch {
        combatants = initiativeEncounter.combatants || [];
      }
      combatants.push(combatant);
      initiativeEncounter.notes = JSON.stringify(combatants);
      initiativeEncounter.combatants = combatants;
    }

    await this.updateSession(resolvedSessionId, { encounters: session.encounters });
  }

  async removeInitiativeCombatant(sessionId: string, combatantId: string): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    const initiativeEncounter: any = session.encounters.find(e => e.name === 'INITIATIVE_TRACKER');
    if (initiativeEncounter) {
      try {
        const combatants: InitiativeCombatant[] = JSON.parse(initiativeEncounter.notes || '[]');
        const filtered = combatants.filter(c => c.id !== combatantId);
        initiativeEncounter.notes = JSON.stringify(filtered);
        initiativeEncounter.combatants = filtered;
      } catch {
        // ignore parse errors
      }
    }

    await this.updateSession(resolvedSessionId, { encounters: session.encounters });
  }

  async updateInitiativeCombatant(sessionId: string, combatantId: string, updates: Partial<InitiativeCombatant>): Promise<void> {
    const { resolvedSessionId, session } = this.getSessionForWrite(sessionId);
    if (!session) throw new Error('Session not found');

    const initiativeEncounter: any = session.encounters.find(e => e.name === 'INITIATIVE_TRACKER');
    if (!initiativeEncounter) throw new Error('Initiative tracker not found');

    let combatants: InitiativeCombatant[] = [];
    try {
      combatants = JSON.parse(initiativeEncounter.notes || '[]');
    } catch {
      combatants = initiativeEncounter.combatants || [];
    }

    const combatant = combatants.find(c => c.id === combatantId);
    if (!combatant) throw new Error('Combatant not found');

    Object.assign(combatant, updates, { id: combatant.id });
    initiativeEncounter.notes = JSON.stringify(combatants);
    initiativeEncounter.combatants = combatants;
    this.sessions.set([...this.sessions()]);
    console.log('[SessionPlannerService] Updated initiative combatant optimistically:', combatantId);

    await this.updateSession(resolvedSessionId, { encounters: session.encounters });
  }

  getInitiativeCombatants(sessionId: string): InitiativeCombatant[] {
    const { session } = this.getSessionForWrite(sessionId);
    if (!session) return [];

    const initiativeEncounter: any = session.encounters.find(e => e.name === 'INITIATIVE_TRACKER');
    if (!initiativeEncounter) return [];

    try {
      const combatants: InitiativeCombatant[] = JSON.parse(initiativeEncounter.notes || '[]');
      return combatants.sort((a, b) => b.initiativeRoll - a.initiativeRoll);
    } catch {
      return [];
    }
  }

  // Stub methods for future implementation
  saveLink(sessionId: string, linkData: any) {
    console.log('Save link to session:', sessionId, linkData);
  }

  addNote(itemId: string, note: string) {
    console.log('Add note:', itemId, note);
  }
}

import { Injectable, signal } from '@angular/core';
import { collection, doc, persistentLocalCache, initializeFirestore, getDocs, getDocsFromCache, getFirestore, query, serverTimestamp, setDoc, deleteDoc } from 'firebase/firestore';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { environment } from '../../environments/environment';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { DndApiService } from './dnd-api.service';

@Injectable({ providedIn: 'root' })
export class CollectionService {
  private readonly firebaseApp: FirebaseApp = getApps().length ? getApp() : initializeApp(environment.firebase);
  // Session-wide reactive collection state for the current user
  readonly collectionItems = signal<any[]>([]);
  private _currentUserId: string | null = null;
  private readonly firestore = this.initializeFirestoreWithCache();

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
      console.warn('[CollectionService] Failed to initialize Firestore with cache:', err);
      return getFirestore(this.firebaseApp);
    }
  }

  private getFirestoreInstance() {
    // Use the initialized firebase app to get a Firestore instance
    return this.firestore;
  }

  async addToCollection(uid: string, entry: { title: string; path: string }): Promise<void> {
    const db = this.getFirestoreInstance();
    const colRef = collection(db, 'users', uid, 'collection');
    const docId = encodeURIComponent(entry.path);
    const docRef = doc(colRef, docId);
    
    // Check if item already exists in collection (prevent duplicates)
    const existingItems = this.collectionItems();
    if (existingItems.some(item => item.path === entry.path)) {
      console.log('[CollectionService] Item already in collection:', entry.path);
      return;
    }
    
    // Generate a temporary ID for optimistic update
    const tempId = 'temp-' + Date.now();
    const item = { id: tempId, ...entry };
    
    try {
      console.log('[CollectionService] Adding to collection for', uid, entry);
      
      // Optimistic update: show item immediately in session
      if (uid === this._currentUserId) {
        const current = this.collectionItems();
        this.collectionItems.set([item, ...current]);
        console.log('[CollectionService] Optimistically updated collectionItems signal with new item');
      }
      
      // Write to Firestore in background
      console.log('[CollectionService] Writing to Firestore...');
      await setDoc(docRef, { ...entry, createdAt: serverTimestamp() }, { merge: true });
      console.log('[CollectionService] Saved doc to Firestore:', docRef.id);
      
      // Replace temp ID with real ID
      if (uid === this._currentUserId) {
        const current = this.collectionItems();
        const updated = current.map((it) => (it.id === tempId ? { ...item, id: docRef.id } : it));
        this.collectionItems.set(updated);
        console.log('[CollectionService] Replaced temp ID with Firestore ID:', docRef.id);
      }
    } catch (err: any) {
      console.error('[CollectionService] addToCollection failed:', err?.message || err);
      // Keep the optimistic update even if write failed (user can retry)
      console.warn('[CollectionService] Item remains in session but Firestore write failed');
    }
  }

  async removeFromCollection(uid: string, itemId: string): Promise<void> {
    const db = this.getFirestoreInstance();
    const colRef = collection(db, 'users', uid, 'collection');
    const docRef = doc(colRef, itemId);

    // Optimistic remove from UI
    if (uid === this._currentUserId) {
      const before = this.collectionItems();
      const updated = before.filter(i => i.id !== itemId);
      this.collectionItems.set(updated);
    }

    try {
      await deleteDoc(docRef);
      console.log('[CollectionService] Deleted collection item', itemId);
    } catch (err: any) {
      console.error('[CollectionService] removeFromCollection failed:', err);
      // On failure, re-fetch collection to restore UI
      try {
        if (uid === this._currentUserId) {
          await this.getUserCollection(uid);
        }
      } catch (e) {
        console.warn('[CollectionService] Failed to refresh collection after delete failure', e);
      }
    }
  }

  async getUserCollection(uid: string): Promise<any[]> {
    const db = this.getFirestoreInstance();
    const colRef = collection(db, 'users', uid, 'collection');
    // Cache-first: try to return cached results immediately, then refresh from server
    try {
      console.log('[CollectionService] Attempting cache read for collection for', uid);
      const cacheSnap = await getDocsFromCache(query(colRef));
      const cacheItems = cacheSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      cacheItems.sort((left, right) => {
        const leftCreated = left.createdAt?.toMillis?.() ?? 0;
        const rightCreated = right.createdAt?.toMillis?.() ?? 0;
        return rightCreated - leftCreated;
      });
      if (uid === this._currentUserId) {
        this.collectionItems.set(cacheItems);
        console.log('[CollectionService] Hydrated collectionItems from cache with', cacheItems.length, 'items');
      }
    } catch (cacheErr) {
      console.debug('[CollectionService] No cache available or cache read failed', String(cacheErr));
    }

    try {
      console.log('[CollectionService] Fetching collection from server for', uid);
      const snap = await getDocs(query(colRef));
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      console.log('[CollectionService] Fetched items count', items.length, 'items:', items);
      items.sort((left, right) => {
        const leftCreated = left.createdAt?.toMillis?.() ?? 0;
        const rightCreated = right.createdAt?.toMillis?.() ?? 0;
        return rightCreated - leftCreated;
      });
      
      // Update signal - we update if this matches current user or if current user ID matches
      // This handles page reload cases where _currentUserId might be null initially
      if (uid === this._currentUserId) {
        this.collectionItems.set(items);
        console.log('[CollectionService] Updated collectionItems signal with', items.length, 'items');
      }
      if (uid === this._currentUserId) {
        this.collectionItems.set(items);
        console.log('[CollectionService] Updated collectionItems signal with', items.length, 'items');
      }
      return items;
    } catch (err) {
      console.error('[CollectionService] getUserCollection failed', err);
      // If server read fails, return whatever is currently in the signal (may be cache)
      const fallback = this.collectionItems();
      console.warn('[CollectionService] Returning cached/fallback collection with', fallback.length, 'items');
      return fallback;
    }
  }

  // Force refresh collection from server and update signal
  async refreshUserCollection(uid: string): Promise<any[]> {
    return this.getUserCollection(uid);
  }

  // Prefetch collection into session signal for quick access
  async prefetchCollectionForUser(uid: string): Promise<void> {
    try {
      console.log('[CollectionService] Prefetching collection for', uid);
      await this.getUserCollection(uid);
      console.log('[CollectionService] Prefetch complete for', uid);
    } catch (e) {
      console.warn('[CollectionService] prefetchCollectionForUser failed', e);
    }
  }

  // Clear session signal on logout
  clearSession() {
    this._currentUserId = null;
    this.collectionItems.set([]);
  }

  // Check if an item is already in the collection by path
  isItemInCollection(path: string): boolean {
    return this.collectionItems().some(item => item.path === path);
  }

  constructor(private dndApiService: DndApiService) {
    // watch auth state to prefetch collection + API categories on login
    try {
      const auth = getAuth(this.firebaseApp);
      onAuthStateChanged(auth, (user) => {
        if (user && user.uid) {
          this._currentUserId = user.uid;
          console.log('[CollectionService] Auth state changed, user logged in:', user.uid);
          // prefetch collection and API categories
          this.prefetchCollectionForUser(user.uid);
          try {
            this.dndApiService.prefetchCategories().catch(() => {});
          } catch (e) {
            // ignore if DndApiService doesn't support prefetch
          }
        } else if (!user) {
          console.log('[CollectionService] Auth state changed, user logged out');
          this.clearSession();
        }
      });
    } catch (e) {
      // If firebase not configured, ignore
    }
  }
}

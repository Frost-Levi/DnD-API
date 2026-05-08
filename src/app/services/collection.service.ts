import { Injectable, signal } from '@angular/core';
import { getFirestore, collection, addDoc, serverTimestamp, query, orderBy, getDocs } from 'firebase/firestore';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { environment } from '../../environments/environment';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { DndApiService } from './dnd-api.service';

@Injectable({ providedIn: 'root' })
export class CollectionService {
  private db = getApps().length ? getApp() : initializeApp(environment.firebase);
  // Session-wide reactive collection state for the current user
  readonly collectionItems = signal<any[]>([]);
  private _currentUserId: string | null = null;

  private getFirestoreInstance() {
    // Use the initialized firebase app to get a Firestore instance
    const app = getApps().length ? getApp() : initializeApp(environment.firebase);
    return getFirestore(app);
  }

  async addToCollection(uid: string, entry: { title: string; path: string }): Promise<void> {
    const db = this.getFirestoreInstance();
    const colRef = collection(db, 'users', uid, 'collection');
    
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
      const docRef = await addDoc(colRef, { ...entry, createdAt: serverTimestamp() });
      console.log('[CollectionService] Added doc to Firestore:', docRef.id);
      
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

  async getUserCollection(uid: string): Promise<any[]> {
    const db = this.getFirestoreInstance();
    const colRef = collection(db, 'users', uid, 'collection');
    const q = query(colRef, orderBy('createdAt', 'desc'));
    try {
      console.log('[CollectionService] Fetching collection for', uid);
      const snap = await getDocs(q);
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      console.log('[CollectionService] Fetched items count', items.length);
      
      // Update signal if this is the current user
      if (uid === this._currentUserId) {
        this.collectionItems.set(items);
        console.log('[CollectionService] Updated collectionItems signal with', items.length, 'items');
      }
      return items;
    } catch (err) {
      console.error('[CollectionService] getUserCollection failed', err);
      throw err;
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

  constructor(private dndApiService: DndApiService) {
    // watch auth state to prefetch collection + API categories on login
    try {
      const auth = getAuth();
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

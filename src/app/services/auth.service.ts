import { Injectable, signal } from '@angular/core';
import { initializeApp, getApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
  type UserCredential,
} from 'firebase/auth';

import { environment } from '../../environments/environment';

type RememberedAuthState = {
  email: string;
  rememberMe: boolean;
};

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly storageKey = 'dnd-api.auth.remembered';
  private readonly guestModeKey = 'dnd-api.auth.guest-mode';
  private readonly firebaseApp: FirebaseApp;
  private readonly auth: Auth;
  private readonly googleProvider = new GoogleAuthProvider();
  readonly currentUser = signal<User | null>(null);
  readonly guestMode = signal(false);

  constructor() {
    this.firebaseApp = getApps().length ? getApp() : initializeApp(environment.firebase);
    this.auth = getAuth(this.firebaseApp);
    this.guestMode.set(localStorage.getItem(this.guestModeKey) === 'true');

    onAuthStateChanged(this.auth, (user) => {
      this.currentUser.set(user);
    });
  }

  private ensureFirebaseConfigured(): void {
    const values = Object.values(environment.firebase);
    const isConfigured = values.every((value) => typeof value === 'string' && value.trim().length > 0 && !value.startsWith('YOUR_'));

    if (!isConfigured) {
      throw new Error('Firebase is not configured. Update src/environments/environment.ts with your project values.');
    }
  }

  private async setPersistenceMode(rememberMe: boolean): Promise<void> {
    await setPersistence(this.auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
  }

  private readRememberedState(): RememberedAuthState | null {
    const raw = localStorage.getItem(this.storageKey);

    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as RememberedAuthState;
    } catch {
      localStorage.removeItem(this.storageKey);
      return null;
    }
  }

  private saveRememberedState(email: string, rememberMe: boolean): void {
    if (!rememberMe) {
      localStorage.removeItem(this.storageKey);
      return;
    }

    localStorage.setItem(this.storageKey, JSON.stringify({ email, rememberMe }));
  }

  private setGuestMode(enabled: boolean): void {
    this.guestMode.set(enabled);

    if (enabled) {
      localStorage.setItem(this.guestModeKey, 'true');
      return;
    }

    localStorage.removeItem(this.guestModeKey);
  }

  getRememberedEmail(): string {
    return this.readRememberedState()?.email ?? '';
  }

  isRememberMeEnabled(): boolean {
    return this.readRememberedState()?.rememberMe ?? false;
  }

  isLoggedIn(): boolean {
    return !!this.currentUser();
  }

  isGuestMode(): boolean {
    return this.guestMode();
  }

  canAccessPrivateAreas(): boolean {
    return !!this.currentUser() && !this.guestMode();
  }

  getCurrentUser(): User | null {
    return this.currentUser();
  }

  async login(email: string, password: string, rememberMe: boolean): Promise<UserCredential> {
    this.ensureFirebaseConfigured();
    await this.setPersistenceMode(rememberMe);
    this.setGuestMode(false);

    const credential = await signInWithEmailAndPassword(this.auth, email, password);
    this.saveRememberedState(email, rememberMe);
    return credential;
  }

  async register(email: string, username: string, password: string, rememberMe: boolean): Promise<UserCredential> {
    this.ensureFirebaseConfigured();
    await this.setPersistenceMode(rememberMe);
    this.setGuestMode(false);

    const credential = await createUserWithEmailAndPassword(this.auth, email, password);
    await updateProfile(credential.user, { displayName: username });
    await credential.user.reload();
    this.currentUser.set(this.auth.currentUser);
    this.saveRememberedState(email, rememberMe);
    return credential;
  }

  async loginWithGoogle(rememberMe: boolean): Promise<UserCredential> {
    this.ensureFirebaseConfigured();
    await this.setPersistenceMode(rememberMe);
    this.setGuestMode(false);

    const credential = await signInWithPopup(this.auth, this.googleProvider);
    this.saveRememberedState(credential.user.email ?? '', rememberMe);
    return credential;
  }

  async loginAsGuest(): Promise<void> {
    this.setGuestMode(true);
    await signOut(this.auth);
    this.currentUser.set(null);
  }

  async forgotPassword(email: string): Promise<void> {
    this.ensureFirebaseConfigured();
    await sendPasswordResetEmail(this.auth, email);
  }

  async logout(): Promise<void> {
    this.setGuestMode(false);
    await signOut(this.auth);
    this.currentUser.set(null);
  }
}

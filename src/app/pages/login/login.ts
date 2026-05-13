import { Component, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss'
})
export class LoginComponent {
  mode: 'login' | 'register' = 'login';
  username = '';
  email = '';
  password = '';
  rememberMe = false;
  loading = false;
  errorMessage = '';
  successMessage = '';

  constructor(
    private router: Router,
    private authService: AuthService
  ) {
    this.email = this.authService.getRememberedEmail();
    this.rememberMe = this.authService.isRememberMeEnabled();
    effect(() => {
      if (this.authService.currentUser()) {
        this.router.navigate(['/compendium']);
      }
    });
  }

  setMode(mode: 'login' | 'register'): void {
    this.mode = mode;
    this.errorMessage = '';
    this.successMessage = '';
  }

  async onSubmit(): Promise<void> {
    this.errorMessage = '';
    this.successMessage = '';

    const email = this.email.trim();
    const password = this.password.trim();
    const username = this.username.trim();

    if (!email || !password) {
      this.errorMessage = 'Enter an email and password.';
      return;
    }

    if (this.mode === 'register' && !username) {
      this.errorMessage = 'Choose a username for your account.';
      return;
    }

    this.loading = true;

    try {
      if (this.mode === 'register') {
        await this.authService.register(email, username, password, this.rememberMe);
        this.successMessage = 'Account created successfully.';
      } else {
        await this.authService.login(email, password, this.rememberMe);
        this.successMessage = 'Signed in successfully.';
      }

      await this.router.navigate(['/compendium']);
    } catch (error: any) {
      this.errorMessage = this.getFriendlyErrorMessage(error?.code ?? error?.message ?? 'Authentication failed.');
    } finally {
      this.loading = false;
    }
  }

  async onGoogleSignIn(): Promise<void> {
    this.errorMessage = '';
    this.successMessage = '';
    this.loading = true;

    try {
      await this.authService.loginWithGoogle(this.rememberMe);
      this.successMessage = 'Signed in with Google.';
      await this.router.navigate(['/compendium']);
    } catch (error: any) {
      this.errorMessage = this.getFriendlyErrorMessage(error?.code ?? error?.message ?? 'Google sign-in failed.');
    } finally {
      this.loading = false;
    }
  }

  async onForgotPassword(): Promise<void> {
    this.errorMessage = '';
    this.successMessage = '';

    const email = this.email.trim();

    if (!email) {
      this.errorMessage = 'Enter your email first, then try forgot password again.';
      return;
    }

    try {
      await this.authService.forgotPassword(email);
      this.successMessage = 'Password reset email sent.';
    } catch (error: any) {
      this.errorMessage = this.getFriendlyErrorMessage(error?.code ?? error?.message ?? 'Reset email failed.');
    }
  }


  async onContinueAsGuest(): Promise<void> {
    this.errorMessage = '';
    this.successMessage = '';
    this.loading = true;

    try {
      await this.authService.loginAsGuest();
      this.successMessage = 'Guest mode enabled.';
      await this.router.navigate(['/compendium']);
    } catch (error: any) {
      this.errorMessage = this.getFriendlyErrorMessage(error?.code ?? error?.message ?? 'Guest login failed.');
    } finally {
      this.loading = false;
    }
  }

  private getFriendlyErrorMessage(errorCode: string): string {
    const normalizedError = errorCode.toLowerCase();

    if (normalizedError.includes('auth/invalid-email')) {
      return 'That email address is not valid.';
    }

    if (normalizedError.includes('auth/user-not-found')) {
      return 'No account exists for that email.';
    }

    if (normalizedError.includes('auth/wrong-password') || normalizedError.includes('auth/invalid-credential')) {
      return 'Incorrect email or password.';
    }

    if (normalizedError.includes('auth/email-already-in-use')) {
      return 'That email is already in use.';
    }

    if (normalizedError.includes('auth/weak-password')) {
      return 'Use a stronger password.';
    }

    if (normalizedError.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in was closed before it completed.';
    }

    if (normalizedError.includes('firebase is not configured')) {
      return 'Firebase is not configured yet. Add your project settings to src/environments/environment.ts.';
    }

    return 'Something went wrong while signing in.';
  }
}

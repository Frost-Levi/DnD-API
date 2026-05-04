import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss'
})
export class LoginComponent {
  email = '';
  password = '';
  rememberMe = false;

  constructor(private router: Router) {}

  onSignIn() {
    // TODO: Implement actual authentication logic
    console.log('Sign in clicked');
    // TODO: Validate credentials
    // TODO: Call auth service
    // For now, navigate to landing page
    this.router.navigate(['/compendium']);
  }

  onForgotPassword() {
    // TODO: Implement forgot password flow
    console.log('Forgot password clicked');
  }

  onContinueAsGuest() {
    // TODO: Implement guest access flow
    console.log('Continue as guest clicked');
    this.router.navigate(['/compendium']);
  }
}

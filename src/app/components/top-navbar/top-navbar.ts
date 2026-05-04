import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Router } from '@angular/router';

@Component({
  selector: 'app-top-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './top-navbar.html',
  styleUrl: './top-navbar.scss'
})
export class TopNavbarComponent {
  currentUser: any = null;

  constructor(private router: Router) {
    // TODO: Get current user from auth service
  }

  onNavigate(page: string) {
    // TODO: Implement navigation
    console.log('Navigate to:', page);
    this.router.navigate([`/${page}`]);
  }

  onLogout() {
    // TODO: Implement logout logic
    console.log('Logout clicked');
    this.router.navigate(['/login']);
  }

  onUserProfile() {
    // TODO: Open user profile menu
    console.log('User profile clicked');
  }
}

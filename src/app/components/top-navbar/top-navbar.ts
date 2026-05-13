import { Component, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Router } from '@angular/router';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-top-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './top-navbar.html',
  styleUrl: './top-navbar.scss'
})
export class TopNavbarComponent {
  currentUserLabel = 'Guest';

  constructor(
    private router: Router,
    private authService: AuthService
  ) {
    effect(() => {
      const user = this.authService.currentUser();
      this.currentUserLabel = user?.displayName?.trim() || user?.email || 'Guest';
    });
  }

  onNavigate(page: string) {
    this.router.navigate([`/${page}`]);
  }

  isGuestMode(): boolean {
    return this.authService.isGuestMode();
  }

  async onLogout(): Promise<void> {
    await this.authService.logout();
    this.router.navigate(['/login']);
  }

  onUserProfile() {
    this.router.navigate(['/login']);
  }
}

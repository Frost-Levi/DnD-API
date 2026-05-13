import { Component, computed, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { TopNavbarComponent } from './components/top-navbar/top-navbar';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, CommonModule, TopNavbarComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('dnd-api');
  readonly isAuthenticated = computed(() => this.authService.canAccessPrivateAreas() || this.authService.isGuestMode());

  constructor(private authService: AuthService) {}
}

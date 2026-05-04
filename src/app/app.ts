import { Component, signal } from '@angular/core';
import { RouterOutlet, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { TopNavbarComponent } from './components/top-navbar/top-navbar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, CommonModule, TopNavbarComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('dnd-api');
  
  // TODO: Track if user is authenticated
  isAuthenticated = false;

  constructor(private router: Router) {
    // TODO: Subscribe to router events to determine if user is on login page
    this.router.events.subscribe(() => {
      // TODO: Set isAuthenticated based on current route
      this.isAuthenticated = this.router.url !== '/login';
    });
  }
}

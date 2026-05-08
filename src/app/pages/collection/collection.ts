import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DndApiCategory, DndApiService } from '../../services/dnd-api.service';
import { CollectionService } from '../../services/collection.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-collection',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './collection.html',
  styleUrl: './collection.scss'
})
export class CollectionComponent implements OnInit {
  private dndApiService = inject(DndApiService);
  private collectionService = inject(CollectionService);
  private authService = inject(AuthService);

  categories: any[] = [];
  loading = false;
  errorMessage = '';
  collectionError = '';

  // Expose the service's reactive collection signal directly to the template
  collectionItems = this.collectionService.collectionItems;


  ngOnInit() {
    // The collection signal is prefetched at login and updated on saves.
    // Template reads directly from collectionItems signal - no manual loading needed.
    console.log('[CollectionComponent] initialized, reading from collectionItems signal');
  }

  async loadCategories() {
    this.loading = true;
    this.errorMessage = '';

    try {
      this.categories = await this.dndApiService.getCategories();
    } catch {
      this.categories = [];
      this.errorMessage = 'Unable to load Compendium categories right now.';
    } finally {
      this.loading = false;
    }
  }

  trackByIndex(_: number, item: any) {
    return item.index || _;
  }

  getCompendiumRoute(path: string): string[] {
    if (!path) return ['/compendium'];
    const parts = path.replace(/^\//, '').split('/').filter(Boolean);
    return ['/compendium', ...parts];
  }
}

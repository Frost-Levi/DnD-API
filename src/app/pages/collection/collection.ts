import { Component, effect, inject } from '@angular/core';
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
export class CollectionComponent {
  private dndApiService = inject(DndApiService);
  private collectionService = inject(CollectionService);
  private authService = inject(AuthService);

  categories: any[] = [];
  loading = false;
  errorMessage = '';
  collectionError = '';

  // Expose the service's reactive collection signal directly to the template
  collectionItems = this.collectionService.collectionItems;

  private readonly authRefreshEffect = effect(() => {
    const user = this.authService.currentUser();

    if (!user) {
      return;
    }

    console.log('[CollectionComponent] Auth resolved, refreshing collection for user', user.uid);
    this.collectionService.getUserCollection(user.uid).catch((err) => {
      console.error('[CollectionComponent] Failed to load collection', err);
      this.collectionError = 'Failed to load collection';
    });
  });

  constructor() {
    // The auth refresh effect is created as a field initializer so it runs in an injection context.
  }

  ngOnInit() {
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

  async removeItem(itemId: string): Promise<void> {
    const user = this.authService.getCurrentUser();
    if (!user) {
      this.collectionError = 'You must be signed in to remove items.';
      return;
    }

    try {
      await this.collectionService.removeFromCollection(user.uid, itemId);
    } catch (err) {
      console.error('[CollectionComponent] removeItem failed', err);
      this.collectionError = 'Failed to remove item from collection.';
    }
  }
}

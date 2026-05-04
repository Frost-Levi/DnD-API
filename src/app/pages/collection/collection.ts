import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FavoritesService } from '../../services/favorites.service';

@Component({
  selector: 'app-collection',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './collection.html',
  styleUrl: './collection.scss'
})
export class CollectionComponent implements OnInit {
  favorites: any[] = [];
  selectedFilter = 'all';

  // TODO: Define filter types
  filterTypes = [
    { value: 'all', label: 'All' },
    { value: 'spells', label: 'Spells' },
    { value: 'monsters', label: 'Monsters' },
    { value: 'items', label: 'Items' },
    { value: 'articles', label: 'Articles' }
  ];

  constructor(private favoritesService: FavoritesService) {}

  ngOnInit() {
    // TODO: Load favorites from service
    // this.favorites = this.favoritesService.getFavorites();
    console.log('Favorites page loaded');
  }

  onFilterChange(filter: string) {
    // TODO: Filter favorites by type
    console.log('Filter changed to:', filter);
    this.selectedFilter = filter;
  }

  onAddNote(favoriteId: string) {
    // TODO: Open modal or form to add note
    console.log('Add note clicked for:', favoriteId);
  }

  onRemoveFavorite(favoriteId: string) {
    // TODO: Remove from favorites
    console.log('Remove favorite clicked for:', favoriteId);
  }

  onSort(sortBy: string) {
    // TODO: Sort favorites
    console.log('Sort by:', sortBy);
  }
}

import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-compendium',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './compendium.html',
  styleUrl: './compendium.scss'
})
export class CompendiumComponent {
  searchQuery = '';

  // TODO: Define D&D content categories
  categories = [
    { name: 'Classes', icon: '⚔️' },
    { name: 'Races', icon: '👤' },
    { name: 'Spells', icon: '✨' },
    { name: 'Monsters', icon: '👹' },
    { name: 'Items', icon: '🎒' },
    { name: 'Rules', icon: '📖' }
  ];

  onSearch() {
    // TODO: Implement search functionality
    console.log('Search query:', this.searchQuery);
  }

  onCategoryClick(category: string) {
    // TODO: Navigate to category page or filter by category
    console.log('Category clicked:', category);
  }
}

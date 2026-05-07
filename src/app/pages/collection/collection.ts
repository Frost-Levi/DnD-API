import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DndApiCategory, DndApiService } from '../../services/dnd-api.service';

@Component({
  selector: 'app-collection',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './collection.html',
  styleUrl: './collection.scss'
})
export class CollectionComponent implements OnInit {
  categories: DndApiCategory[] = [];
  loading = false;
  errorMessage = '';

  constructor(private dndApiService: DndApiService) {}

  ngOnInit() {
    this.loadCategories();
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

  trackByIndex(_: number, category: DndApiCategory) {
    return category.index;
  }
}

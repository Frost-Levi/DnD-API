import { Component, OnInit, NgZone, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { DndApiService, DndApiCategory } from '../../services/dnd-api.service';

@Component({
  selector: 'app-compendium',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './compendium.html',
  styleUrl: './compendium.scss'
})
export class CompendiumComponent implements OnInit {
  categories: DndApiCategory[] = [];
  loading = false;
  errorMessage = '';

  constructor(
    private dndApiService: DndApiService,
    private router: Router,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    console.log('CompendiumComponent initialized');
    this.loadCategories();
  }

  loadCategories() {
    console.log('loadCategories called, loading=', this.loading);
    this.loading = true;
    this.errorMessage = '';
    this.cdr.markForCheck();

    this.dndApiService
      .getCategories()
      .then((categories) => {
        console.log('Categories loaded:', categories.length);
        this.ngZone.run(() => {
          this.categories = categories;
          this.loading = false;
          this.cdr.markForCheck();
        });
      })
      .catch((error) => {
        console.error('Error loading categories:', error);
        this.ngZone.run(() => {
          this.errorMessage = 'Unable to load Compendium categories right now.';
          this.loading = false;
          this.cdr.markForCheck();
        });
      });
  }

  onCategoryClick(category: DndApiCategory) {
    // Navigate into the category using its index
    this.router.navigate(['/compendium', category.index]);
  }

  trackByIndex(_: number, category: DndApiCategory) {
    return category.index;
  }
}

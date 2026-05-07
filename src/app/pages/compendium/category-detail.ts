import { Component, OnInit, NgZone, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Location } from '@angular/common';
import { DndApiService, DndApiItem } from '../../services/dnd-api.service';

@Component({
  selector: 'app-category-detail',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './category-detail.html',
  styleUrl: './category-detail.scss'
})
export class CategoryDetailComponent implements OnInit {
  items: DndApiItem[] = [];
  loading = false;
  errorMessage = '';
  breadcrumbs: { label: string; path: string }[] = [];
  currentPath = '';
  isTerminalItem = false;
  terminalItemData: any = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private dndApiService: DndApiService,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.route.params.subscribe((params: any) => {
      this.loadContent(params);
    });
  }

  loadContent(params: any) {
    this.loading = true;
    this.errorMessage = '';
    this.items = [];
    this.isTerminalItem = false;
    this.terminalItemData = null;
    this.cdr.markForCheck();

    // Build the API path from route parameters
    const pathSegments: string[] = [];
    if (params['category']) pathSegments.push(params['category']);
    if (params['subcategory']) pathSegments.push(params['subcategory']);
    if (params['item']) pathSegments.push(params['item']);

    this.currentPath = `/${pathSegments.join('/')}`;

    // Build breadcrumbs
    this.buildBreadcrumbs(params);

    // Fetch content from the API
    this.dndApiService
      .getContentByPathWithMetadata(this.currentPath)
      .then((result) => {
        this.ngZone.run(() => {
          if (result.isTerminal) {
            this.isTerminalItem = true;
            this.terminalItemData = result.data[0];
            this.items = [];
          } else {
            this.isTerminalItem = false;
            this.items = result.data;
          }
          this.loading = false;
          this.cdr.markForCheck();
        });
      })
      .catch((error) => {
        console.error(error);
        this.ngZone.run(() => {
          this.errorMessage = 'Unable to load content for this category.';
          this.loading = false;
          this.cdr.markForCheck();
        });
      });
  }

  buildBreadcrumbs(params: any) {
    this.breadcrumbs = [{ label: 'Compendium', path: '/compendium' }];

    if (params['category']) {
      this.breadcrumbs.push({
        label: this.formatLabel(params['category']),
        path: `/compendium/${params['category']}`
      });
    }

    if (params['subcategory']) {
      this.breadcrumbs.push({
        label: this.formatLabel(params['subcategory']),
        path: `/compendium/${params['category']}/${params['subcategory']}`
      });
    }

    if (params['item']) {
      this.breadcrumbs.push({
        label: this.formatLabel(params['item']),
        path: `/compendium/${params['category']}/${params['subcategory']}/${params['item']}`
      });
    }
  }

  formatLabel(text: string): string {
    return text
      .split('-')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  onItemClick(item: DndApiItem) {
    if (item.url) {
      const segments = this.resolveApiUrlToRouteSegments(item.url);
      this.router.navigate(['compendium', ...segments]);
    }
  }

  goBack() {
    this.location.back();
  }

  goToTerminalLink(url: string) {
    const segments = this.resolveApiUrlToRouteSegments(url);
    this.router.navigate(['compendium', ...segments]);
  }

  navigateToBreadcrumb(path: string) {
    this.router.navigateByUrl(path);
  }

  trackByIndex(_: number, item: DndApiItem) {
    return item.index;
  }

  formatFieldName(name: string): string {
    return name
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  getFieldName(key: any): string {
    const keyStr = typeof key === 'string' ? key : String(key);
    return this.formatFieldName(keyStr);
  }

  shouldDisplaySimpleProperty(key: any, value: any): boolean {
    const keyStr = typeof key === 'string' ? key : String(key);
    
    // Skip these fields entirely
    if (keyStr === 'index' || keyStr === 'name' || keyStr === 'url' || keyStr === 'updated_at') {
      return false;
    }
    
    // Only display simple values (not objects or arrays)
    if (typeof value === 'object') {
      return false;
    }
    
    return true;
  }

  shouldDisplayComplexProperty(key: any, value: any): boolean {
    const keyStr = typeof key === 'string' ? key : String(key);
    
    // Skip these fields
    if (keyStr === 'index' || keyStr === 'name' || keyStr === 'url' || keyStr === 'updated_at') {
      return false;
    }
    
    // Only display complex values (objects)
    if (typeof value !== 'object') {
      return false;
    }
    
    // Skip empty arrays
    if (Array.isArray(value) && value.length === 0) {
      return false;
    }
    
    // Skip empty objects
    if (!Array.isArray(value) && Object.keys(value).length === 0) {
      return false;
    }
    
    return true;
  }

  isArray(value: any): boolean {
    return Array.isArray(value);
  }

  isArrayOfItems(value: any): boolean {
    // Check if this is an array of D&D API items (objects with index and name)
    if (!Array.isArray(value) || value.length === 0) {
      return false;
    }

    // Check if first item has both index and name properties
    const firstItem = value[0];
    return (
      typeof firstItem === 'object' &&
      firstItem !== null &&
      typeof firstItem.index === 'string' &&
      typeof firstItem.name === 'string'
    );
  }

  isLinkObject(value: any): boolean {
    return (
      typeof value === 'object' &&
      value !== null &&
      typeof value.index === 'string' &&
      typeof value.name === 'string' &&
      typeof value.url === 'string'
    );
  }

  isArrayOfObjectRecords(value: any): boolean {
    if (!Array.isArray(value) || value.length === 0) {
      return false;
    }

    // Check if every entry is an object (not an array, but can have any properties)
    return value.every((entry) => typeof entry === 'object' && entry !== null && !Array.isArray(entry));
  }

  isActionsArray(prop: any): boolean {
    const key = String(prop.key).toLowerCase();
    const value = prop.value;
    
    // Check if key suggests it's an actions array
    if (['actions', 'legendary_actions', 'lair_actions', 'reactions'].some(k => key.includes(k))) {
      // Must be an array
      if (!Array.isArray(value) || value.length === 0) {
        return false;
      }
      // Should have at least some object entries
      return value.some((entry) => typeof entry === 'object' && entry !== null);
    }
    
    return false;
  }

  shouldRenderAsNestedRecords(key: string | number | symbol, value: any): boolean {
    const lowerKey = String(key).toLowerCase();
    
    // If the key suggests it's a list of records, always render as nested
    if (['actions', 'legendary_actions', 'lair_actions', 'reactions'].some(k => lowerKey.includes(k)) && Array.isArray(value)) {
      return value.length > 0;
    }

    // If it's an array of object records, render as nested records
    if (this.isArrayOfObjectRecords(value)) {
      return true;
    }

    return false;
  }

  getLinkButtonLabel(item: DndApiItem): string {
    return this.formatLabel(item.name);
  }

  getRecordTitle(item: any): string {
    if (item?.name) {
      return this.formatLabel(item.name);
    }

    if (item?.action_name) {
      return this.formatFieldName(item.action_name);
    }

    if (item?.title) {
      return this.formatLabel(item.title);
    }

    return 'Record';
  }

  shouldDisplayNestedValue(value: any): boolean {
    if (value === null || value === undefined) {
      return false;
    }

    if (Array.isArray(value)) {
      return value.length > 0;
    }

    if (typeof value === 'object') {
      return Object.keys(value).length > 0;
    }

    return true;
  }

  formatNestedValue(value: any): string {
    if (value === null || value === undefined) {
      return '';
    }

    if (Array.isArray(value)) {
      return value.map((entry) => this.formatNestedValue(entry)).filter(Boolean).join(', ');
    }

    if (typeof value === 'object') {
      if (this.isLinkObject(value)) {
        return this.formatLabel(value.name);
      }

      return Object.entries(value)
        .map(([key, entryValue]) => `${this.formatFieldName(key)}: ${this.formatNestedValue(entryValue)}`)
        .filter(Boolean)
        .join(' • ');
    }

    return String(value);
  }

  private resolveApiUrlToRouteSegments(url: string): string[] {
    const relativePath = url.replace(/^\/api\/2014/, '').replace(/^\//, '');
    return relativePath.split('/').filter(Boolean);
  }
}

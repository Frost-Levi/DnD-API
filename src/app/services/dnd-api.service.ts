import { Injectable } from '@angular/core';

export interface DndApiCategory {
  index: string;
  name: string;
  url: string;
}

export interface DndApiItem {
  index: string;
  name: string;
  url?: string;
  [key: string]: any;
}

interface DndApiRootResponse {
  count: number;
  results: DndApiCategory[];
}

interface DndApiContentResponse {
  count?: number;
  results?: DndApiItem[];
  [key: string]: any;
}

@Injectable({
  providedIn: 'root'
})
export class DndApiService {
  private readonly apiRoot = 'https://www.dnd5eapi.co/api';
  private _categoriesCache: DndApiCategory[] | null = null;
  private _contentCache: Record<string, any[]> = {};

  async getCategories(): Promise<DndApiCategory[]> {
    // return cached copy if present
    if (this._categoriesCache) {
      return this._categoriesCache;
    }

    try {
      const response = await fetch(this.apiRoot);

      if (!response.ok) {
        throw new Error('Failed to load D&D API categories.');
      }

      const data = (await response.json()) as any;
      console.log('API Root Response:', data);

      const categories: DndApiCategory[] = [];

      // The API returns an object where keys are category names and values are URLs
      for (const [key, value] of Object.entries(data)) {
        if (typeof value === 'string') {
          categories.push({
            index: key,
            name: key
              .split('-')
              .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
              .join(' '),
            url: value
          });
        }
      }

      this._categoriesCache = categories;
      console.log('Parsed Categories:', categories);
      return categories;
    } catch (error) {
      console.error('Error fetching categories:', error);
      throw error;
    }
  }

  async getContentByPath(path: string): Promise<DndApiItem[]> {
    // check cache first
    const cacheKey = path;
    if (this._contentCache[cacheKey]) {
      return this._contentCache[cacheKey];
    }

    const fullUrl = `${this.apiRoot}${path}`;
    const response = await fetch(fullUrl);

    if (!response.ok) {
      throw new Error(`Failed to load content from ${path}`);
    }

    const data = (await response.json()) as DndApiContentResponse;
    console.log(`API Response for ${path}:`, data);
    
    let result: DndApiItem[] = [];
    // Return results array if it exists
    if (data.results && Array.isArray(data.results)) {
      result = data.results;
    } else if (data['index'] && data['name']) {
      console.log(`Returning single item as array for ${path}`);
      result = [data as unknown as DndApiItem];
    } else {
      console.log(`No items or results found for ${path}`);
      result = [];
    }

    this._contentCache[cacheKey] = result;
    return result;
  }

  async getContentByPathWithMetadata(path: string): Promise<{ data: any[]; isTerminal: boolean }> {
    const cacheKey = path + ':meta';
    if (this._contentCache[cacheKey]) {
      const cached = this._contentCache[cacheKey];
      // cached items indicate whether terminal or not by length and shape
      const isTerminal = cached.length === 1 && (cached[0].index && cached[0].name);
      return { data: cached, isTerminal };
    }

    const fullUrl = `${this.apiRoot}${path}`;
    const response = await fetch(fullUrl);

    if (!response.ok) {
      throw new Error(`Failed to load content from ${path}`);
    }

    const data = (await response.json()) as DndApiContentResponse;
    console.log(`API Response for ${path}:`, data);
    
    let result: any[] = [];
    let isTerminal = false;
    if (data.results && Array.isArray(data.results)) {
      result = data.results;
      isTerminal = false;
    } else if (data['index'] && data['name']) {
      console.log(`Terminal item detected for ${path}`);
      result = [data as unknown as DndApiItem];
      isTerminal = true;
    } else {
      console.log(`No items or results found for ${path}`);
      result = [];
      isTerminal = false;
    }

    this._contentCache[cacheKey] = result;
    // also keep non-meta cache for direct content calls
    this._contentCache[path] = result;
    return { data: result, isTerminal };
  }

  async getItemDetail(path: string): Promise<DndApiItem> {
    const cacheKey = path;
    if (this._contentCache[cacheKey] && this._contentCache[cacheKey].length > 0) {
      return this._contentCache[cacheKey][0];
    }

    const fullUrl = `${this.apiRoot}${path}`;
    const response = await fetch(fullUrl);

    if (!response.ok) {
      throw new Error(`Failed to load item from ${path}`);
    }

    const data = (await response.json()) as DndApiItem;
    // cache as single-item array
    this._contentCache[cacheKey] = [data];
    return data;
  }

  // Prefetch categories for the session
  async prefetchCategories(): Promise<void> {
    try {
      await this.getCategories();
    } catch (e) {
      // ignore prefetch errors
    }
  }
}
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

  async getCategories(): Promise<DndApiCategory[]> {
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

      console.log('Parsed Categories:', categories);
      return categories;
    } catch (error) {
      console.error('Error fetching categories:', error);
      throw error;
    }
  }

  async getContentByPath(path: string): Promise<DndApiItem[]> {
    const fullUrl = `${this.apiRoot}${path}`;
    const response = await fetch(fullUrl);

    if (!response.ok) {
      throw new Error(`Failed to load content from ${path}`);
    }

    const data = (await response.json()) as DndApiContentResponse;
    console.log(`API Response for ${path}:`, data);
    
    // Return results array if it exists
    if (data.results && Array.isArray(data.results)) {
      return data.results;
    }
    
    // If it's a single item (has index/name properties), wrap it in an array
    if (data['index'] && data['name']) {
      console.log(`Returning single item as array for ${path}`);
      return [data as unknown as DndApiItem];
    }
    
    console.log(`No items or results found for ${path}`);
    return [];
  }

  async getContentByPathWithMetadata(path: string): Promise<{ data: any[]; isTerminal: boolean }> {
    const fullUrl = `${this.apiRoot}${path}`;
    const response = await fetch(fullUrl);

    if (!response.ok) {
      throw new Error(`Failed to load content from ${path}`);
    }

    const data = (await response.json()) as DndApiContentResponse;
    console.log(`API Response for ${path}:`, data);
    
    // If it has a results array, it's a collection (not terminal)
    if (data.results && Array.isArray(data.results)) {
      return { data: data.results, isTerminal: false };
    }
    
    // If it's a single item (has index/name), it's terminal
    if (data['index'] && data['name']) {
      console.log(`Terminal item detected for ${path}`);
      return { data: [data as unknown as DndApiItem], isTerminal: true };
    }
    
    console.log(`No items or results found for ${path}`);
    return { data: [], isTerminal: false };
  }

  async getItemDetail(path: string): Promise<DndApiItem> {
    const fullUrl = `${this.apiRoot}${path}`;
    const response = await fetch(fullUrl);

    if (!response.ok) {
      throw new Error(`Failed to load item from ${path}`);
    }

    const data = (await response.json()) as DndApiItem;
    return data;
  }
}
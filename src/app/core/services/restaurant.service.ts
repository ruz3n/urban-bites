import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';

import { Restaurant, RestaurantData } from '../models/restaurant.models';

export const RESTAURANT_DATA_URL = 'assets/data/restaurants.json';

/**
 * Loads the (fictional, sample) restaurants once and shares them, sorted by
 * `order`. A failed load is not cached, so a retry requests the file again.
 */
@Injectable({ providedIn: 'root' })
export class RestaurantService {
  private readonly data$: Observable<RestaurantData>;

  constructor(http: HttpClient) {
    this.data$ = http.get<RestaurantData>(RESTAURANT_DATA_URL).pipe(
      map((data) => ({ ...data, restaurants: [...data.restaurants].sort((a, b) => a.order - b.order) })),
      shareReplay(1),
    );
  }

  getRestaurants(): Observable<Restaurant[]> {
    return this.data$.pipe(map((data) => data.restaurants));
  }

  /** The restaurant with this id, or null when unknown. */
  getRestaurant(id: string): Observable<Restaurant | null> {
    return this.data$.pipe(map((data) => data.restaurants.find((r) => r.id === id) ?? null));
  }

  /** States that the restaurants are fictional demo data. */
  getNotice(): Observable<string> {
    return this.data$.pipe(map((data) => data.notice));
  }
}

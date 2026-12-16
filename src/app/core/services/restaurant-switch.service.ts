import { Injectable } from '@angular/core';
import { BehaviorSubject, catchError, firstValueFrom, of } from 'rxjs';

import { RestaurantService } from './restaurant.service';

export interface SwitchRequest {
  fromName: string;
  toName: string;
  /** Settles the request; only the first answer counts. */
  answer(confirmed: boolean): void;
}

/**
 * Asks the customer to confirm a restaurant switch (shown by the one
 * SwitchRestaurantDialogComponent). Only one request is open at a time: a new
 * request answers any open one with "cancel", so there are never two dialogs.
 */
@Injectable({ providedIn: 'root' })
export class RestaurantSwitchService {
  readonly request$ = new BehaviorSubject<SwitchRequest | null>(null);

  constructor(private readonly restaurants: RestaurantService) {}

  /** Resolves true when the customer chooses "Switch restaurant". */
  async confirm(fromId: string, toId: string): Promise<boolean> {
    const [fromName, toName] = await Promise.all([this.nameOf(fromId), this.nameOf(toId)]);
    return new Promise<boolean>((resolve) => {
      this.request$.value?.answer(false);
      const request: SwitchRequest = {
        fromName,
        toName,
        answer: (confirmed) => {
          if (this.request$.value === request) {
            this.request$.next(null);
          }
          resolve(confirmed);
        },
      };
      this.request$.next(request);
    });
  }

  private async nameOf(id: string): Promise<string> {
    const restaurant = await firstValueFrom(this.restaurants.getRestaurant(id).pipe(catchError(() => of(null))));
    return restaurant?.name ?? 'another restaurant';
  }
}

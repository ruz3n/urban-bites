import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BehaviorSubject, combineLatest, map, switchMap } from 'rxjs';

import { Restaurant } from '../../../core/models/restaurant.models';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { toLoadState } from '../../../core/utils/load-state';
import { menuImage } from '../../../core/utils/menu-images';
import { restaurantLink, restaurantMenuLink } from '../../../core/utils/restaurant-links';

@Component({
  selector: 'app-restaurant-directory',
  templateUrl: './restaurant-directory.component.html',
  styleUrls: ['./restaurant-directory.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantDirectoryComponent {
  readonly image = menuImage;
  readonly restaurantLink = restaurantLink;
  readonly menuLink = restaurantMenuLink;
  readonly cardSizes = '(min-width: 1024px) 300px, (min-width: 600px) 50vw, 100vw';

  private readonly retry$ = new BehaviorSubject<void>(undefined);

  readonly state$ = this.retry$.pipe(
    switchMap(() =>
      toLoadState(
        combineLatest([this.restaurants.getRestaurants(), this.restaurants.getNotice()]).pipe(
          map(([list, notice]) => ({ list, notice })),
        ),
      ),
    ),
  );

  constructor(private readonly restaurants: RestaurantService) {}

  retry(): void {
    this.retry$.next();
  }

  trackById(_: number, restaurant: Restaurant): string {
    return restaurant.id;
  }
}

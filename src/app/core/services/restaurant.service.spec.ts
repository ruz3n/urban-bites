import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { DEFAULT_RESTAURANT_ID } from '../config/restaurants';
import { OTHER_RESTAURANT_ID, RESTAURANT_FIXTURE } from '../../testing/menu-fixture';
import { RESTAURANT_DATA_URL, RestaurantService } from './restaurant.service';

describe('RestaurantService', () => {
  let service: RestaurantService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(RestaurantService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the file once, shares it and sorts restaurants by order', () => {
    let first: string[] = [];
    let second: string[] = [];
    let notice = '';
    service.getRestaurants().subscribe((list) => (first = list.map((r) => r.id)));
    service.getRestaurants().subscribe((list) => (second = list.map((r) => r.id)));
    service.getNotice().subscribe((text) => (notice = text));
    http.expectOne(RESTAURANT_DATA_URL).flush(RESTAURANT_FIXTURE);
    expect(first).toEqual([DEFAULT_RESTAURANT_ID, OTHER_RESTAURANT_ID]);
    expect(second).toEqual(first);
    expect(notice).toBe('Test restaurants.');
  });

  it('finds a restaurant by id, or null for an unknown id', () => {
    let found: string | undefined;
    let missing: unknown = 'unset';
    service.getRestaurant(OTHER_RESTAURANT_ID).subscribe((r) => (found = r?.name));
    service.getRestaurant('nope').subscribe((r) => (missing = r));
    http.expectOne(RESTAURANT_DATA_URL).flush(RESTAURANT_FIXTURE);
    expect(found).toBe('Other Test Restaurant');
    expect(missing).toBeNull();
  });

  it('does not cache a failed load, so a retry requests the file again', () => {
    let failed = false;
    service.getRestaurants().subscribe({ error: () => (failed = true) });
    http.expectOne(RESTAURANT_DATA_URL).flush('offline', { status: 0, statusText: 'Unknown Error' });
    expect(failed).toBeTrue();

    let loaded = 0;
    service.getRestaurants().subscribe((list) => (loaded = list.length));
    http.expectOne(RESTAURANT_DATA_URL).flush(RESTAURANT_FIXTURE);
    expect(loaded).toBe(2);
  });
});

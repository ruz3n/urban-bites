import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { MenuData } from '../models/menu.models';
import { MENU_FIXTURE, MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID } from '../../testing/menu-fixture';
import { MENU_DATA_URL, MenuService } from './menu.service';

describe('MenuService', () => {
  let service: MenuService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(MenuService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the file once, shares it and sorts categories by order', () => {
    let first: string[] = [];
    let second: string[] = [];
    service.getMenu().subscribe((m) => (first = m.categories.map((c) => c.id)));
    service.getMenu().subscribe((m) => (second = m.categories.map((c) => c.id)));
    http.expectOne(MENU_DATA_URL).flush(MENU_FIXTURE);
    expect(first).toEqual(['cat-a', 'cat-b']);
    expect(second).toEqual(first);
  });

  it('returns featured items', () => {
    let featured: string[] = [];
    service.getFeatured().subscribe((items) => (featured = items.map((i) => i.id)));
    http.expectOne(MENU_DATA_URL).flush(MENU_FIXTURE);
    expect(featured).toEqual(['a1']);
  });

  it('finds an item with its category, or null for an unknown id', () => {
    let found: string | undefined;
    let missing: unknown = 'unset';
    service.getItem('b1').subscribe((r) => (found = r?.category?.name));
    service.getItem('nope').subscribe((r) => (missing = r));
    http.expectOne(MENU_DATA_URL).flush(MENU_FIXTURE);
    expect(found).toBe('Cat B');
    expect(missing).toBeNull();
  });

  it('keeps the current pages on the original restaurant: getMenu, getFeatured and getItem ignore other restaurants', () => {
    let menuItems: string[] = [];
    let menuCategories: string[] = [];
    let featured: string[] = [];
    let foreign: unknown = 'unset';
    service.getMenu().subscribe((m) => {
      menuItems = m.items.map((i) => i.id);
      menuCategories = m.categories.map((c) => c.id);
    });
    service.getFeatured().subscribe((items) => (featured = items.map((i) => i.id)));
    service.getItem('o1').subscribe((r) => (foreign = r));
    http.expectOne(MENU_DATA_URL).flush(MULTI_MENU_FIXTURE);
    expect(menuItems).toEqual(['a1', 'a2', 'b1']);
    expect(menuCategories).toEqual(['cat-a', 'cat-b']);
    expect(featured).toEqual(['a1']);
    expect(foreign).toBeNull();
  });

  it('returns only the requested restaurant’s categories (sorted) and dishes, from one shared load', () => {
    let other: MenuData | undefined;
    let unknown: MenuData | undefined;
    service.getRestaurantMenu(OTHER_RESTAURANT_ID).subscribe((m) => (other = m));
    service.getRestaurantMenu('no-such-restaurant').subscribe((m) => (unknown = m));
    http.expectOne(MENU_DATA_URL).flush(MULTI_MENU_FIXTURE);
    expect(other?.categories.map((c) => c.id)).toEqual(['oth-x', 'oth-y']);
    expect(other?.items.map((i) => i.id)).toEqual(['o1', 'o2']);
    expect(other?.items.every((i) => i.restaurantId === OTHER_RESTAURANT_ID)).toBeTrue();
    expect(unknown).toEqual({ categories: [], items: [] });
  });

  it('finds a dish only within its own restaurant', () => {
    let own: string | undefined;
    let wrongRestaurant: unknown = 'unset';
    let missing: unknown = 'unset';
    service.getRestaurantItem(OTHER_RESTAURANT_ID, 'o2').subscribe((r) => (own = r?.category?.name));
    service.getRestaurantItem(OTHER_RESTAURANT_ID, 'a1').subscribe((r) => (wrongRestaurant = r));
    service.getRestaurantItem(OTHER_RESTAURANT_ID, 'nope').subscribe((r) => (missing = r));
    http.expectOne(MENU_DATA_URL).flush(MULTI_MENU_FIXTURE);
    expect(own).toBe('Other Y');
    expect(wrongRestaurant).toBeNull();
    expect(missing).toBeNull();
  });

  it('does not cache a failed load, so a retry requests the file again', () => {
    let failed = false;
    service.getMenu().subscribe({ error: () => (failed = true) });
    http.expectOne(MENU_DATA_URL).flush('offline', { status: 0, statusText: 'Unknown Error' });
    expect(failed).toBeTrue();

    let loaded = 0;
    service.getMenu().subscribe((m) => (loaded = m.items.length));
    http.expectOne(MENU_DATA_URL).flush(MENU_FIXTURE);
    expect(loaded).toBe(3);
  });
});

import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { MENU_FIXTURE } from '../../testing/menu-fixture';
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

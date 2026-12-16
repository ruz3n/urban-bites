import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { RestaurantSwitchService } from '../../../core/services/restaurant-switch.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { RESTAURANT_FIXTURE, OTHER_RESTAURANT_ID } from '../../../testing/menu-fixture';
import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { SwitchRestaurantDialogComponent } from './switch-restaurant-dialog.component';

describe('SwitchRestaurantDialogComponent', () => {
  let fixture: ComponentFixture<SwitchRestaurantDialogComponent>;
  let switcher: RestaurantSwitchService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [SwitchRestaurantDialogComponent],
      providers: [
        {
          provide: RestaurantService,
          useValue: { getRestaurant: (id: string) => of(RESTAURANT_FIXTURE.restaurants.find((r) => r.id === id) ?? null) },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SwitchRestaurantDialogComponent);
    switcher = TestBed.inject(RestaurantSwitchService);
    fixture.detectChanges();
  });

  afterEach(() => fixture.componentInstance.dialog.nativeElement.open && fixture.componentInstance.dialog.nativeElement.close());

  const dialog = () => fixture.componentInstance.dialog.nativeElement;
  const button = (label: string) =>
    Array.from(dialog().querySelectorAll('button')).find((b) => b.textContent?.trim() === label)!;
  /** Lets the name lookup and the dialog's close event run. */
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    }
  };

  it('opens a modal naming both restaurants, with Cancel focused first', async () => {
    switcher.confirm(R, OTHER_RESTAURANT_ID);
    await settle();
    expect(dialog().open).toBeTrue();
    expect(dialog().querySelector('h2')?.textContent).toBe('Switch restaurant?');
    expect(dialog().textContent?.replace(/\s+/g, ' ')).toContain(
      'Your cart contains items from Default Test Restaurant. Switching to Other Test Restaurant will clear your current cart.',
    );
    expect(dialog().textContent).toContain('Do you want to continue?');
    expect(document.activeElement?.textContent?.trim()).toBe('Cancel');
  });

  it('answers false on Cancel and true on Switch restaurant, then closes', async () => {
    const cancelled = switcher.confirm(R, OTHER_RESTAURANT_ID);
    await settle();
    button('Cancel').click();
    await settle();
    expect(await cancelled).toBeFalse();
    expect(dialog().open).toBeFalse();

    const confirmed = switcher.confirm(R, OTHER_RESTAURANT_ID);
    await settle();
    button('Switch restaurant').click();
    await settle();
    expect(await confirmed).toBeTrue();
    expect(dialog().open).toBeFalse();
    expect(switcher.request$.value).toBeNull();
  });

  it('treats Esc (closing without a choice) as Cancel', async () => {
    const answer = switcher.confirm(R, OTHER_RESTAURANT_ID);
    await settle();
    dialog().close();
    await settle();
    expect(await answer).toBeFalse();
  });

  it('never shows two dialogs: a new request cancels the open one', async () => {
    const first = switcher.confirm(R, OTHER_RESTAURANT_ID);
    await settle();
    const second = switcher.confirm(OTHER_RESTAURANT_ID, R);
    await settle();
    expect(await first).toBeFalse();
    expect(dialog().open).toBeTrue();
    expect(dialog().textContent).toContain('Your cart contains items from Other Test Restaurant');
    button('Switch restaurant').click();
    await settle();
    expect(await second).toBeTrue();
  });
});

import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { AppComponent } from './app.component';
import { of } from 'rxjs';

import { CART_STORAGE } from './core/services/cart-storage';
import { MenuService } from './core/services/menu.service';
import { SharedModule } from './shared/shared.module';
import { MENU_FIXTURE } from './testing/menu-fixture';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RouterTestingModule,
        SharedModule
      ],
      declarations: [
        AppComponent
      ],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have as title 'urban-bites'`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('urban-bites');
  });

  it('should render the header, main region and footer', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-header .site-header__brand')?.textContent).toContain('Urban');
    expect(compiled.querySelector('main#main-content')).toBeTruthy();
    expect(compiled.querySelector('app-footer')).toBeTruthy();
  });

  it('should only link to routes that exist', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.navLinks.map((link) => link.path)).toEqual(['/']);
    expect(app.orderAction).toBeNull();
    expect(app.cartRoute).toBeNull();
  });
});

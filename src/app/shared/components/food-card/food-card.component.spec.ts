import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';

import { FoodCardComponent } from './food-card.component';

describe('FoodCardComponent', () => {
  let fixture: ComponentFixture<FoodCardComponent>;
  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [FoodCardComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(FoodCardComponent);
    fixture.componentInstance.name = 'Test Dish';
    fixture.componentInstance.price = 1250;
  });

  it('renders a plain name and no srcset by default (existing behaviour)', () => {
    fixture.componentInstance.imageUrl = 'a.webp';
    fixture.detectChanges();
    expect(el().querySelector('a')).toBeNull();
    expect(el().querySelector('img')?.hasAttribute('srcset')).toBeFalse();
    expect(el().querySelector('img')?.getAttribute('alt')).toBe('Test Dish');
  });

  it('adds responsive sources, decorative alt and a details link when given', () => {
    const card = fixture.componentInstance;
    card.imageUrl = 'a-400.webp';
    card.imageSrcset = 'a-400.webp 400w, a-800.webp 800w';
    card.imageSizes = '100vw';
    card.imageAlt = '';
    card.link = ['/menu', 'a'];
    fixture.detectChanges();
    const img = el().querySelector('img')!;
    expect(img.getAttribute('srcset')).toBe('a-400.webp 400w, a-800.webp 800w');
    expect(img.getAttribute('sizes')).toBe('100vw');
    expect(img.getAttribute('alt')).toBe('');
    expect(el().querySelector('h3 a')?.getAttribute('href')).toBe('/menu/a');
  });
});

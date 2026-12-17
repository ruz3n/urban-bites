import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';

import { PROMO_INTERVAL_MS, PromoCarouselComponent } from './promo-carousel.component';

describe('PromoCarouselComponent', () => {
  let fixture: ComponentFixture<PromoCarouselComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [PromoCarouselComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(PromoCarouselComponent);
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const slides = () => Array.from(el().querySelectorAll<HTMLElement>('.promo__slide'));
  const activeIndex = () => slides().findIndex((s) => s.classList.contains('promo__slide--active'));
  const text = (node: Element, selector: string) => node.querySelector(selector)?.textContent?.trim();
  const button = (label: string) => el().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  /** Starts the carousel playing, whatever the test browser's motion setting. */
  const start = () => {
    fixture.componentInstance.playing = true;
    fixture.detectChanges();
  };

  it('shows exactly three offers, each with its restaurant, offer, text and its own menu link', () => {
    start();
    expect(slides().map((s) => [text(s, '.promo__restaurant'), text(s, '.promo__headline'), text(s, '.promo__text')])).toEqual([
      ['Saathi Kitchen', '50% OFF on Momos', 'Enjoy your favourite momos at half price.'],
      ['Ember & Bun', 'Buy 1 Burger, Get 1 FREE', 'Double the burger goodness with this special offer.'],
      ['Chiya Chautari', '20% OFF — Winter Special', 'Warm up this winter with your favourite drinks and treats.'],
    ]);
    const ctas = slides().map((s) => s.querySelector('a')!);
    expect(ctas.map((a) => a.textContent?.trim())).toEqual(['Order Now', 'Order Now', 'Order Now']);
    expect(ctas.map((a) => a.getAttribute('href'))).toEqual([
      '/restaurants/saathi-kitchen/menu',
      '/restaurants/ember-and-bun/menu',
      '/restaurants/chiya-chautari/menu',
    ]);
    expect(ctas.some((a) => a.getAttribute('href')?.startsWith('/menu'))).toBeFalse();
    expect(slides().map((s) => s.querySelector('img')!.getAttribute('src'))).toEqual([
      'assets/images/menu/chicken-steam-momo-400.webp',
      'assets/images/menu/urban-chicken-burger-400.webp',
      'assets/images/menu/masala-chiya-400.webp',
    ]);
    expect(slides().every((s) => !!s.querySelector('img')!.alt)).toBeTrue();
  });

  it('shows one offer at a time; hidden offers are out of the tab order and the accessibility tree', () => {
    start();
    expect(activeIndex()).toBe(0);
    expect(slides().map((s) => s.getAttribute('aria-hidden'))).toEqual([null, 'true', 'true']);
    expect(slides().map((s) => s.hasAttribute('inert'))).toEqual([false, true, true]);
    expect(slides().map((s) => s.getAttribute('aria-label'))).toEqual(['1 of 3', '2 of 3', '3 of 3']);
  });

  it('moves with Previous and Next, wrapping round at both ends', () => {
    start();
    button('Next offer').click();
    fixture.detectChanges();
    expect(activeIndex()).toBe(1);
    button('Previous offer').click();
    button('Previous offer').click();
    fixture.detectChanges();
    expect(activeIndex()).toBe(2);
    button('Next offer').click();
    fixture.detectChanges();
    expect(activeIndex()).toBe(0);
  });

  it('jumps to an offer from its dot and marks that dot as current', () => {
    start();
    const dots = Array.from(el().querySelectorAll<HTMLButtonElement>('.promo__dot'));
    expect(dots.map((d) => d.getAttribute('aria-label'))).toEqual([
      'Show offer 1: Saathi Kitchen',
      'Show offer 2: Ember & Bun',
      'Show offer 3: Chiya Chautari',
    ]);
    dots[2].click();
    fixture.detectChanges();
    expect(activeIndex()).toBe(2);
    expect(dots.map((d) => d.getAttribute('aria-current'))).toEqual([null, null, 'true']);
  });

  it('rotates on its own, and stops while hovered, focused or paused', fakeAsync(() => {
    start();
    tick(PROMO_INTERVAL_MS);
    fixture.detectChanges();
    expect(activeIndex()).toBe(1);
    expect(el().querySelector('.promo__slides')?.getAttribute('aria-live')).toBe('off');

    const section = el().querySelector('.promo')!;
    section.dispatchEvent(new MouseEvent('mouseenter'));
    tick(PROMO_INTERVAL_MS * 2);
    fixture.detectChanges();
    expect(activeIndex()).toBe(1);
    section.dispatchEvent(new MouseEvent('mouseleave'));

    button('Next offer').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    tick(PROMO_INTERVAL_MS * 2);
    fixture.detectChanges();
    expect(activeIndex()).toBe(1);
    expect(el().querySelector('.promo__slides')?.getAttribute('aria-live')).toBe('polite');
    button('Next offer').dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));

    button('Pause offers').click();
    fixture.detectChanges();
    tick(PROMO_INTERVAL_MS * 2);
    fixture.detectChanges();
    expect(activeIndex()).toBe(1);
    expect(button('Play offers')).toBeTruthy();

    button('Play offers').click();
    tick(PROMO_INTERVAL_MS);
    fixture.detectChanges();
    expect(activeIndex()).toBe(2);
    discardPeriodicTasks();
  }));

  it('starts paused when the customer prefers reduced motion', () => {
    spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);
    const reduced = TestBed.createComponent(PromoCarouselComponent);
    expect(reduced.componentInstance.playing).toBeFalse();
  });
});

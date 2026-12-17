import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
} from '@angular/core';

import { menuImage } from '../../../core/utils/menu-images';
import { restaurantMenuLink } from '../../../core/utils/restaurant-links';

export interface Promotion {
  restaurantId: string;
  restaurant: string;
  headline: string;
  text: string;
  /** A photo already in assets/images/menu. */
  image: string;
  imageAlt: string;
}

/** Visual demo offers only: no discount is applied in the cart or at checkout. */
export const PROMOTIONS: Promotion[] = [
  {
    restaurantId: 'saathi-kitchen',
    restaurant: 'Saathi Kitchen',
    headline: '50% OFF on Momos',
    text: 'Enjoy your favourite momos at half price.',
    image: 'chicken-steam-momo',
    imageAlt: 'Steamed momos on a plate beside a small dish of dipping sauce',
  },
  {
    restaurantId: 'ember-and-bun',
    restaurant: 'Ember & Bun',
    headline: 'Buy 1 Burger, Get 1 FREE',
    text: 'Double the burger goodness with this special offer.',
    image: 'urban-chicken-burger',
    imageAlt: 'A burger in a sesame bun served with fries',
  },
  {
    restaurantId: 'chiya-chautari',
    restaurant: 'Chiya Chautari',
    headline: '20% OFF — Winter Special',
    text: 'Warm up this winter with your favourite drinks and treats.',
    image: 'masala-chiya',
    imageAlt: 'Two glasses of milky masala tea with rusks and whole spices',
  },
];

export const PROMO_INTERVAL_MS = 6000;

/** Homepage offer banners: rotates every few seconds unless paused, hovered, focused or reduced motion is set. */
@Component({
  selector: 'app-promo-carousel',
  templateUrl: './promo-carousel.component.html',
  styleUrls: ['./promo-carousel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PromoCarouselComponent implements OnInit, OnDestroy {
  readonly slides = PROMOTIONS;
  readonly menuLink = restaurantMenuLink;
  readonly image = menuImage;

  active = 0;
  /** The customer's play/pause choice; starts paused when they prefer reduced motion. */
  playing = !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  hovered = false;
  focused = false;

  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly zone: NgZone,
    private readonly cdr: ChangeDetectorRef,
    private readonly host: ElementRef<HTMLElement>,
  ) {}

  get rotating(): boolean {
    return this.playing && !this.hovered && !this.focused;
  }

  ngOnInit(): void {
    // Outside the zone so a ticking timer never keeps the app "unstable" (service worker, tests).
    this.zone.runOutsideAngular(() => {
      this.timer = setInterval(() => {
        if (this.rotating) {
          this.zone.run(() => this.show(this.active + 1));
        }
      }, PROMO_INTERVAL_MS);
    });
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  show(index: number): void {
    this.active = (index + this.slides.length) % this.slides.length;
    this.cdr.markForCheck();
  }

  togglePlay(): void {
    this.playing = !this.playing;
  }

  onFocusOut(event: FocusEvent): void {
    this.focused = this.host.nativeElement.contains(event.relatedTarget as Node | null);
  }
}

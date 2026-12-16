import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Presentational card for a single menu item.
 *
 * All data arrives through inputs; the card holds no menu data and performs no
 * cart actions. Future actions (e.g. "Add to cart") can be projected into the
 * footer with an element carrying the `cardActions` attribute.
 */
@Component({
  selector: 'app-food-card',
  templateUrl: './food-card.component.html',
  styleUrls: ['./food-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodCardComponent {
  @Input() name = '';
  @Input() description: string | null = null;
  /** Price in Nepalese rupees (NPR). Hidden when null. */
  @Input() price: number | null = null;
  @Input() category: string | null = null;
  @Input() vegetarian = false;
  @Input() featured = false;
  /** Alternative text for the image. Defaults to the item name; pass '' when the image is decorative. */
  @Input() imageAlt: string | null = null;
  /** Optional responsive sources, e.g. "a-400.webp 400w, a-800.webp 800w". */
  @Input() imageSrcset: string | null = null;
  /** Rendered image width hint for `imageSrcset`. */
  @Input() imageSizes: string | null = null;
  /** Optional router link; when set the item name links there and the whole card is clickable. */
  @Input() link: string | unknown[] | null = null;

  private url: string | null = null;
  imageFailed = false;

  /** Image URL. A neutral placeholder is shown when missing or if it fails to load. */
  @Input()
  set imageUrl(value: string | null | undefined) {
    this.url = value?.trim() || null;
    this.imageFailed = false;
  }
  get imageUrl(): string | null {
    return this.url;
  }

  get showImage(): boolean {
    return this.url !== null && !this.imageFailed;
  }

  get altText(): string {
    return this.imageAlt ?? this.name;
  }

  get hasPrice(): boolean {
    return typeof this.price === 'number' && Number.isFinite(this.price) && this.price >= 0;
  }

  onImageError(): void {
    this.imageFailed = true;
  }
}

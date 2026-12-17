import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  Input,
  ViewChild,
} from '@angular/core';

import { MenuItem } from '../../../core/models/menu.models';
import { itemImage } from '../../../core/utils/menu-images';
import { PlatformCategory } from '../../../core/utils/platform-categories';
import { categoryLink } from '../../../core/utils/restaurant-links';

export interface CategoryEntry {
  category: PlatformCategory;
  /** The dish that pictures the category. */
  item: MenuItem;
}

/**
 * The homepage's category row. Each step moves exactly one row of categories
 * (CSS sizes items so a whole number fit), so none is skipped; the last step
 * stops at the end. Swiping and Tab also scroll it.
 */
@Component({
  selector: 'app-category-carousel',
  templateUrl: './category-carousel.component.html',
  styleUrls: ['./category-carousel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryCarouselComponent implements AfterViewInit {
  @Input() entries: CategoryEntry[] = [];
  @ViewChild('list', { static: true }) list!: ElementRef<HTMLUListElement>;

  readonly image = itemImage;
  readonly link = categoryLink;
  smooth = !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  atStart = true;
  atEnd = true;

  constructor(private readonly cdr: ChangeDetectorRef) {}

  ngAfterViewInit(): void {
    this.update();
    this.cdr.detectChanges();
  }

  @HostListener('window:resize')
  update(): void {
    const el = this.list.nativeElement;
    this.atStart = el.scrollLeft <= 1;
    this.atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
    this.cdr.markForCheck();
  }

  /** Scrolls one row of categories back (-1) or forward (1). */
  step(direction: -1 | 1): void {
    if (direction < 0 ? this.atStart : this.atEnd) {
      return;
    }
    const el = this.list.nativeElement;
    const style = getComputedStyle(el);
    const row = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + parseFloat(style.columnGap);
    el.scrollBy({ left: direction * row, behavior: this.smooth ? 'smooth' : 'auto' });
  }

  trackByCategory(_: number, entry: CategoryEntry): string {
    return entry.category.id;
  }
}

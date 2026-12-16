import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

import { MenuCategory } from '../../models';

/**
 * Horizontal category selector. Scrolls sideways on narrow screens.
 * Holds no selection state of its own: the parent passes `activeId` and
 * listens to `categorySelected`.
 */
@Component({
  selector: 'app-category-nav',
  templateUrl: './category-nav.component.html',
  styleUrls: ['./category-nav.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryNavComponent {
  @Input() categories: MenuCategory[] = [];
  @Input() activeId: string | null = null;
  /** Accessible name of the navigation landmark. */
  @Input() label = 'Menu categories';

  @Output() readonly categorySelected = new EventEmitter<string>();

  select(category: MenuCategory, button: HTMLElement): void {
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (category.id !== this.activeId) {
      this.categorySelected.emit(category.id);
    }
  }

  trackById(_: number, category: MenuCategory): string {
    return category.id;
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostBinding,
  HostListener,
  Input,
  ViewChild,
} from '@angular/core';

import { NavLink } from '../../models';

let nextHeaderId = 0;

/**
 * Site header: wordmark, primary navigation, a primary action and the cart
 * indicator. On small screens the navigation collapses into a disclosure panel.
 *
 * Only renders the links and action it is given, so the parent decides which
 * routes exist. The cart count is passed straight through to the indicator.
 */
@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderComponent {
  @Input() navLinks: NavLink[] = [];
  /** Prominent call to action (e.g. "Order now"); hidden when null. */
  @Input() primaryAction: NavLink | null = null;
  @Input() cartCount = 0;
  @Input() cartRoute: string | null = null;
  /** Stick to the top of the viewport while scrolling. */
  @Input()
  @HostBinding('class.is-sticky')
  sticky = true;

  @ViewChild('menuToggle') private menuToggle?: ElementRef<HTMLButtonElement>;

  readonly navId = `ub-primary-nav-${nextHeaderId++}`;
  menuOpen = false;

  get hasNavigation(): boolean {
    return this.navLinks.length > 0 || this.primaryAction !== null;
  }

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  closeMenu(): void {
    this.menuOpen = false;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.menuOpen) {
      this.closeMenu();
      this.menuToggle?.nativeElement.focus();
    }
  }

  trackByPath(_: number, link: NavLink): string {
    return link.path;
  }
}

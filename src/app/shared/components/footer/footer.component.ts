import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

import { NavLink } from '../../models';

/**
 * Site footer: wordmark, navigation and copyright.
 * Contact details are intentionally absent until real ones are supplied.
 */
@Component({
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FooterComponent {
  @Input() navLinks: NavLink[] = [];

  readonly year = new Date().getFullYear();

  trackByPath(_: number, link: NavLink): string {
    return link.path;
  }
}

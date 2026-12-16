import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
} from '@angular/core';

/**
 * Small confirmation message pinned to the bottom of the screen. The live
 * region is always rendered so screen readers announce new messages. When a
 * message appears over the focused control, the page scrolls just enough to
 * keep that control visible (WCAG 2.4.11).
 */
@Component({
  selector: 'app-toast',
  template: `
    <div role="status" aria-live="polite">
      <div *ngIf="message" class="toast">
        <span>{{ message }}</span>
        <a *ngIf="linkText && linkPath" class="toast__link" [routerLink]="linkPath" (click)="dismiss.emit()">{{ linkText }}</a>
      </div>
    </div>
  `,
  styleUrls: ['./toast.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastComponent implements OnChanges {
  @Input() message: string | null = null;
  @Input() linkText: string | null = null;
  @Input() linkPath: string | null = null;
  @Output() readonly dismiss = new EventEmitter<void>();

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  ngOnChanges(): void {
    if (this.message) {
      setTimeout(() => this.keepFocusVisible());
    }
  }

  private keepFocusVisible(): void {
    const toast = this.host.nativeElement.querySelector('.toast');
    const focused = document.activeElement;
    if (!toast || !focused || focused === document.body || toast.contains(focused)) {
      return;
    }
    const overlap = focused.getBoundingClientRect().bottom - toast.getBoundingClientRect().top;
    if (overlap > 0) {
      window.scrollBy({ top: overlap + 16 });
    }
  }
}

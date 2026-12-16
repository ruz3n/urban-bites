import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';

import { RestaurantSwitchService, SwitchRequest } from '../../../core/services/restaurant-switch.service';

/** Native modal dialog (focus trap, Esc = Cancel) for confirming a restaurant switch. */
@Component({
  selector: 'app-switch-restaurant-dialog',
  templateUrl: './switch-restaurant-dialog.component.html',
  styleUrls: ['./switch-restaurant-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Default,
})
export class SwitchRestaurantDialogComponent implements OnInit, OnDestroy {
  @ViewChild('dialog', { static: true }) dialog!: ElementRef<HTMLDialogElement>;

  request: SwitchRequest | null = null;
  private sub?: Subscription;

  constructor(
    private readonly switcher: RestaurantSwitchService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.sub = this.switcher.request$.subscribe((request) => this.show(request));
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  choose(confirmed: boolean): void {
    this.dialog.nativeElement.close(confirmed ? 'switch' : 'cancel');
  }

  /** Esc, Cancel and Switch all close the dialog; this settles the request once. */
  onClose(): void {
    const el = this.dialog.nativeElement;
    if (el.open || !this.request) {
      return;
    }
    const request = this.request;
    this.request = null;
    request.answer(el.returnValue === 'switch');
  }

  private show(request: SwitchRequest | null): void {
    const el = this.dialog.nativeElement;
    this.request = request;
    if (!request) {
      if (el.open) {
        el.close();
      }
      return;
    }
    el.returnValue = '';
    // Render the text and buttons first, so the dialog opens with Cancel focused.
    this.cdr.detectChanges();
    if (!el.open) {
      el.showModal();
    }
  }
}

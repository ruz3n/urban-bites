import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

/**
 * − / value / + control. Buttons at a bound stay focusable (aria-disabled)
 * so keyboard focus is never lost when a limit is reached.
 */
@Component({
  selector: 'app-quantity-stepper',
  templateUrl: './quantity-stepper.component.html',
  styleUrls: ['./quantity-stepper.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuantityStepperComponent {
  @Input() value = 1;
  @Input() min = 1;
  @Input() max = 20;
  /** Name of what is being counted, used in button labels, e.g. "Kheer". */
  @Input() itemName = '';
  /** Announce value changes politely. Turn off when the parent announces instead. */
  @Input() announce = true;

  @Output() readonly valueChange = new EventEmitter<number>();

  get atMin(): boolean {
    return this.value <= this.min;
  }

  get atMax(): boolean {
    return this.value >= this.max;
  }

  step(delta: number): void {
    const next = Math.min(this.max, Math.max(this.min, this.value + delta));
    if (next !== this.value) {
      this.valueChange.emit(next);
    }
  }
}

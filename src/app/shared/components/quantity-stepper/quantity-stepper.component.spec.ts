import { ComponentFixture, TestBed } from '@angular/core/testing';

import { QuantityStepperComponent } from './quantity-stepper.component';

describe('QuantityStepperComponent', () => {
  let fixture: ComponentFixture<QuantityStepperComponent>;
  let emitted: number[];

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [QuantityStepperComponent] });
    fixture = TestBed.createComponent(QuantityStepperComponent);
    emitted = [];
    fixture.componentInstance.valueChange.subscribe((v) => emitted.push(v));
    fixture.componentInstance.itemName = 'Kheer';
  });

  const buttons = () => (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button');

  it('labels its buttons with the dish name and steps within bounds', () => {
    fixture.componentInstance.value = 1;
    fixture.detectChanges();
    const [minus, plus] = Array.from(buttons());
    expect(minus.getAttribute('aria-label')).toBe('Decrease quantity of Kheer');
    expect(plus.getAttribute('aria-label')).toBe('Increase quantity of Kheer');
    expect(minus.getAttribute('aria-disabled')).toBe('true');
    minus.click();
    plus.click();
    expect(emitted).toEqual([2]);
  });

  it('stops at the maximum but keeps the button focusable', () => {
    fixture.componentInstance.value = 20;
    fixture.componentInstance.max = 20;
    fixture.detectChanges();
    const plus = buttons()[1];
    expect(plus.disabled).toBeFalse();
    expect(plus.getAttribute('aria-disabled')).toBe('true');
    plus.click();
    expect(emitted).toEqual([]);
  });
});

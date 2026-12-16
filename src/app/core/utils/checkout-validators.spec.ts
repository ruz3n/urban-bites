import { FormControl, FormGroup } from '@angular/forms';

import {
  checkoutErrorMessage,
  deliveryAddressValidator,
  nameValidator,
  notesValidator,
  phoneValidator,
} from './checkout-validators';

const run = (validator: typeof nameValidator, value: string) => validator(new FormControl(value));

describe('checkout validators', () => {
  it('name: required, 2–80 characters after trimming', () => {
    expect(run(nameValidator, '   ')).toEqual({ required: true });
    expect(run(nameValidator, ' A ')).toEqual({ minlength: true });
    expect(run(nameValidator, 'Al')).toBeNull();
    expect(run(nameValidator, 'x'.repeat(80))).toBeNull();
    expect(run(nameValidator, 'x'.repeat(81))).toEqual({ maxlength: true });
  });

  it('phone: exactly 10 digits starting with 97 or 98', () => {
    expect(run(phoneValidator, '')).toEqual({ required: true });
    expect(run(phoneValidator, '9801234567')).toBeNull();
    expect(run(phoneValidator, '9712345678')).toBeNull();
    for (const bad of ['9612345678', '980123456', '98012345678', '98-0123456', '980 123 4567', '+9779801234567', '98012345ab']) {
      expect(run(phoneValidator, bad)).withContext(bad).toEqual({ phone: true });
    }
  });

  it('address: required and max 200 only when delivery is chosen', () => {
    const group = new FormGroup({
      fulfilment: new FormControl('delivery'),
      address: new FormControl('', deliveryAddressValidator),
    });
    const address = group.controls.address;
    address.updateValueAndValidity();
    expect(address.errors).toEqual({ required: true });
    address.setValue('x'.repeat(200));
    expect(address.errors).toBeNull();
    address.setValue('x'.repeat(201));
    expect(address.errors).toEqual({ maxlength: true });
    group.controls.fulfilment.setValue('pickup');
    address.updateValueAndValidity();
    expect(address.errors).toBeNull();
  });

  it('notes: optional, max 300', () => {
    expect(run(notesValidator, '')).toBeNull();
    expect(run(notesValidator, 'x'.repeat(300))).toBeNull();
    expect(run(notesValidator, 'x'.repeat(301))).toEqual({ maxlength: true });
  });

  it('gives a message per error', () => {
    expect(checkoutErrorMessage('phone', { phone: true })).toBe('Enter a 10-digit mobile number starting with 97 or 98, digits only.');
    expect(checkoutErrorMessage('address', { required: true })).toBe('Enter a delivery address.');
    expect(checkoutErrorMessage('name', null)).toBeNull();
  });
});

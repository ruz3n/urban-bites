import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Approved Phase 5 field rules. */
export const CHECKOUT_RULES = {
  nameMin: 2,
  nameMax: 80,
  /** Exactly 10 digits, starting with 97 or 98. */
  phonePattern: /^9[78]\d{8}$/,
  addressMax: 200,
  notesMax: 300,
} as const;

const text = (control: AbstractControl): string => String(control.value ?? '').trim();

/** Full name: required, 2–80 characters after trimming. */
export const nameValidator: ValidatorFn = (control): ValidationErrors | null => {
  const value = text(control);
  if (!value) {
    return { required: true };
  }
  if (value.length < CHECKOUT_RULES.nameMin) {
    return { minlength: true };
  }
  return value.length > CHECKOUT_RULES.nameMax ? { maxlength: true } : null;
};

/** Phone: required, exactly 10 digits starting with 97 or 98 (no spaces or symbols). */
export const phoneValidator: ValidatorFn = (control): ValidationErrors | null => {
  const value = text(control);
  if (!value) {
    return { required: true };
  }
  return CHECKOUT_RULES.phonePattern.test(value) ? null : { phone: true };
};

/** Address: required only when the sibling `fulfilment` control is 'delivery'; max 200 characters. */
export const deliveryAddressValidator: ValidatorFn = (control): ValidationErrors | null => {
  if (control.parent?.get('fulfilment')?.value !== 'delivery') {
    return null;
  }
  const value = text(control);
  if (!value) {
    return { required: true };
  }
  return value.length > CHECKOUT_RULES.addressMax ? { maxlength: true } : null;
};

/** Notes: optional, max 300 characters. */
export const notesValidator: ValidatorFn = (control): ValidationErrors | null =>
  text(control).length > CHECKOUT_RULES.notesMax ? { maxlength: true } : null;

const MESSAGES: Record<string, Record<string, string>> = {
  name: {
    required: 'Enter your full name.',
    minlength: `Name must be at least ${CHECKOUT_RULES.nameMin} characters.`,
    maxlength: `Name must be ${CHECKOUT_RULES.nameMax} characters or fewer.`,
  },
  phone: {
    required: 'Enter your phone number.',
    phone: 'Enter a 10-digit mobile number starting with 97 or 98, digits only.',
  },
  address: {
    required: 'Enter a delivery address.',
    maxlength: `Address must be ${CHECKOUT_RULES.addressMax} characters or fewer.`,
  },
  notes: {
    maxlength: `Notes must be ${CHECKOUT_RULES.notesMax} characters or fewer.`,
  },
};

/** The message for a field's first error, or null when it is valid. */
export function checkoutErrorMessage(field: string, errors: ValidationErrors | null): string | null {
  if (!errors) {
    return null;
  }
  const key = Object.keys(errors)[0];
  return MESSAGES[field]?.[key] ?? 'Check this field.';
}

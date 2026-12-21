import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import { PESO_MAX_ERROR, PESO_NEGATIVE_ERROR } from '../ui/peso-input/peso-text.util';
import { createFormErrors } from './form-errors';

describe('createFormErrors', () => {
  const setup = () => {
    const form = new FormGroup({ amount: new FormControl<number | null>(null, [Validators.required]) });
    const errors = TestBed.runInInjectionContext(() => createFormErrors(form));
    form.controls.amount.markAsTouched();
    return { form, errors };
  };

  it('leaves an amount over the cap to the peso field, which says it itself', () => {
    const { form, errors } = setup();
    form.controls.amount.setErrors({ [PESO_MAX_ERROR]: { max: 99_999_999.99 } });

    expect(errors.fieldError('amount')).toBeNull();
  });

  it('leaves a negative amount to the peso field, even when the form has a minimum too', () => {
    const { form, errors } = setup();
    form.controls.amount.setErrors({ min: { min: 0.01, actual: -100 }, [PESO_NEGATIVE_ERROR]: { actual: -100 } });

    expect(errors.fieldError('amount', { min: 'Amount must be at least ₱0.01.' })).toBeNull();
  });

  it('still names any other problem with the field', () => {
    const { errors } = setup();

    expect(errors.fieldError('amount', { required: 'Enter an amount.' })).toBe('Enter an amount.');
  });

  it('reads as changed only while the values differ from the last reset', () => {
    const { form, errors } = setup();
    form.reset({ amount: 500 });
    expect(errors.changed()).toBe(false);

    form.controls.amount.setValue(750);
    form.controls.amount.markAsDirty();
    expect(errors.changed()).toBe(true);

    form.controls.amount.setValue(500);
    expect(errors.dirty()).toBe(true);
    expect(errors.changed()).toBe(false);
  });

  it('tracks whether the form is invalid', () => {
    const { form, errors } = setup();
    expect(errors.invalid()).toBe(true);

    form.controls.amount.setValue(1);
    expect(errors.invalid()).toBe(false);
  });
});

import { Signal, WritableSignal, computed, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormResetEvent, PristineChangeEvent, type FormGroup } from '@angular/forms';

import { PESO_MAX_ERROR, PESO_NEGATIVE_ERROR } from '../ui/peso-input/peso-text.util';

export interface FormErrors {
  submitted: WritableSignal<boolean>;
  dirty: Signal<boolean>;
  /** The form is invalid right now, for disabling its submit button. */
  invalid: Signal<boolean>;
  /**
   * The values differ from the last reset. Unlike `dirty`, typing a change and
   * then undoing it reads as unchanged again.
   */
  changed: Signal<boolean>;
  fieldError(name: string, overrides?: Record<string, string>): string | null;
  reset(): void;
}

export function createFormErrors(form: FormGroup): FormErrors {
  const tick = toSignal(form.events, { initialValue: null });
  const submitted = signal(false);
  const dirty = computed(() => {
    tick();
    return form.dirty;
  });
  const invalid = computed(() => {
    tick();
    return form.invalid;
  });

  // A reset, or anything else that marks the form pristine, sets what "unchanged" means.
  let baseline = JSON.stringify(form.getRawValue());
  form.events.pipe(takeUntilDestroyed()).subscribe((event) => {
    if (event instanceof FormResetEvent || (event instanceof PristineChangeEvent && event.pristine)) {
      baseline = JSON.stringify(form.getRawValue());
    }
  });
  const changed = computed(() => {
    tick();
    return form.dirty && JSON.stringify(form.getRawValue()) !== baseline;
  });

  function fieldError(name: string, overrides?: Record<string, string>): string | null {
    tick();
    const control = form.get(name);
    if (!control) return null;
    const show = control.invalid && (control.touched || submitted());
    if (!show) return null;

    const errors = control.errors ?? {};
    // A peso field says itself that an amount can't be negative. That also covers
    // a `min` error on the same amount, so nothing is repeated here.
    if (PESO_NEGATIVE_ERROR in errors) return null;
    // A peso field shows its own over-the-cap message, so it is not repeated here.
    const keys = Object.keys(errors).filter((key) => key !== PESO_MAX_ERROR);
    if (keys.length === 0 && PESO_MAX_ERROR in errors) return null;
    for (const key of keys) {
      const override = overrides?.[key];
      if (override) return override;
      switch (key) {
        case 'required':
          return 'This field is required.';
        case 'minlength':
          return `Too short. Use at least ${(errors[key] as { requiredLength: number }).requiredLength} characters.`;
        case 'maxlength':
          return 'Too long.';
        case 'email':
          return 'Enter a valid email address.';
        case 'min':
          return `Must be at least ${(errors[key] as { min: number }).min}.`;
        case 'max':
          return `Must be ${(errors[key] as { max: number }).max} or less.`;
        case 'pattern':
          return 'Check the format.';
      }
    }
    return overrides?.['default'] ?? 'Check this field.';
  }

  return {
    submitted,
    dirty,
    invalid,
    changed,
    fieldError,
    reset: () => submitted.set(false),
  };
}

import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import {
  type ControlValueAccessor,
  type AbstractControl,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';
import { PIcon } from '@primeicons/angular/p-icon';
import { InputGroup } from 'primeng/inputgroup';
import { InputGroupAddon } from 'primeng/inputgroupaddon';
import { InputText } from 'primeng/inputtext';

import { PHONE_ERROR, isValidPhone, parsePhone, phoneDisplay, phoneValue } from '../../utils/phone.util';

/** Keeps digits, spaces, dashes and brackets, plus a `+` only as the first character. */
function sanitize(raw: string): string {
  const leadingPlus = raw.trimStart().startsWith('+');
  const rest = raw.replace(/[^\d\s()-]/g, '');
  return (leadingPlus ? '+' : '') + rest.trimStart();
}

/**
 * A contact number. `+63` sits outside the field, so staff type the local
 * number (`0917…` works too) and it reads 917 123 4567 once the field is left.
 * Typing a `+` first switches to an international number, kept as typed.
 * The control's value is what the API stores, e.g. `+63 917 123 4567`.
 */
@Component({
  selector: 'app-phone-input',
  imports: [InputGroup, InputGroupAddon, InputText, PIcon],
  template: `
    <p-inputgroup styleClass="field-host">
      <p-inputgroup-addon styleClass="min-w-[3.25rem] text-[13px] tabular-nums text-muted">
        @if (international()) {
          <svg pIcon="globe" [size]="14" aria-hidden="true"></svg>
          <span class="sr-only">International number</span>
        } @else {
          <span aria-hidden="true">+63</span>
          <span class="sr-only">Philippines, +63</span>
        }
      </p-inputgroup-addon>
      <input
        pInputText
        type="tel"
        inputmode="tel"
        autocomplete="tel-national"
        maxlength="21"
        [attr.id]="inputId() ?? null"
        [attr.aria-describedby]="ariaDescribedBy() ?? null"
        [attr.aria-invalid]="invalid() || null"
        [attr.aria-required]="required() || null"
        [invalid]="invalid()"
        [placeholder]="international() ? '+1 415 555 0132' : '917 123 4567'"
        [disabled]="disabled()"
        [value]="text()"
        (input)="onInput($event)"
        (blur)="onBlur()"
      />
    </p-inputgroup>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PhoneInput), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => PhoneInput), multi: true },
  ],
  host: { class: 'block' },
})
export class PhoneInput implements ControlValueAccessor, Validator {
  readonly inputId = input<string>();
  readonly ariaDescribedBy = input<string>();
  readonly invalid = input(false);
  readonly required = input(false);

  readonly text = signal('');
  readonly disabled = signal(false);
  /** A `+` other than +63 means the number carries its own country code. */
  readonly international = computed(() => {
    const text = this.text().trim();
    return text.startsWith('+') && !text.replace(/[\s()-]/g, '').startsWith('+63');
  });

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: unknown): void {
    this.text.set(phoneDisplay(parsePhone(typeof value === 'string' ? value : '')));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  validate(control: AbstractControl): ValidationErrors | null {
    const value = control.value as unknown;
    return typeof value === 'string' && !isValidPhone(value) ? { [PHONE_ERROR]: true } : null;
  }

  onInput(event: Event): void {
    const element = event.target as HTMLInputElement;
    const clean = sanitize(element.value);
    if (clean !== element.value) element.value = clean;
    this.text.set(clean);
    this.onChange(phoneValue(parsePhone(clean)));
  }

  /** Leaving the field tidies it: `0917-123-4567` reads 917 123 4567, `+63 917…` drops its prefix. */
  onBlur(): void {
    this.text.set(phoneDisplay(parsePhone(this.text())));
    this.onTouched();
  }
}

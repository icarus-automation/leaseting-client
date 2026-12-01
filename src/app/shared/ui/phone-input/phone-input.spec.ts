import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { PhoneInput } from './phone-input';

@Component({
  imports: [ReactiveFormsModule, PhoneInput],
  template: `<app-phone-input inputId="phone" [formControl]="control" />`,
})
class Host {
  readonly control = new FormControl('', { nonNullable: true });
}

describe('PhoneInput', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  const field = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#phone')!;
  const prefix = () => (fixture.nativeElement as HTMLElement).querySelector('.p-inputgroupaddon')!.textContent!.trim();

  function type(text: string): void {
    field().value = text;
    field().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('shows a saved number without its +63, and leaves the control alone', () => {
    host.control.reset('09171234567');
    fixture.detectChanges();

    expect(field().value).toBe('917 123 4567');
    expect(prefix()).toContain('+63');
    expect(host.control.value).toBe('09171234567');
    expect(host.control.dirty).toBe(false);
  });

  it('saves a typed local number with +63, and tidies it when the field is left', () => {
    type('0917-1234567');

    expect(host.control.value).toBe('+63 917 123 4567');
    expect(host.control.valid).toBe(true);

    field().dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(field().value).toBe('917 123 4567');
  });

  it('switches to an international number when it starts with +', () => {
    type('+1 415 555 0132');

    expect(host.control.value).toBe('+1 415 555 0132');
    expect(host.control.valid).toBe(true);
    expect(prefix()).toContain('International');
  });

  it('drops letters and flags a number that is too short', () => {
    type('917abc12');

    expect(field().value).toBe('91712');
    expect(host.control.hasError('phone')).toBe(true);
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ErrorBanner } from './error-banner';

describe('ErrorBanner', () => {
  let fixture: ComponentFixture<ErrorBanner>;
  let retries: number;

  beforeEach(async () => {
    fixture = TestBed.createComponent(ErrorBanner);
    retries = 0;
    fixture.componentInstance.retry.subscribe(() => (retries += 1));
    fixture.componentRef.setInput('message', 'Could not load the audit log.');
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  function alert(): HTMLElement {
    return fixture.nativeElement.querySelector('[role="alert"]');
  }

  it('announces the message at once', () => {
    expect(alert().textContent!.trim()).toBe('Could not load the audit log.');
    expect(alert().getAttribute('aria-live')).toBe('assertive');
    expect(fixture.nativeElement.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });

  it('follows a changed message', async () => {
    fixture.componentRef.setInput('message', 'Server down.');
    await fixture.whenStable();

    expect(alert().textContent!.trim()).toBe('Server down.');
  });

  it('offers no button unless it can retry', () => {
    expect(alert().querySelector('button')).toBeNull();
  });

  it('emits retry from its Retry button', async () => {
    fixture.componentRef.setInput('retryable', true);
    await fixture.whenStable();
    const button = alert().querySelector('button')!;

    button.click();

    expect(button.textContent!.trim()).toBe('Retry');
    expect(button.type).toBe('button');
    expect(retries).toBe(1);
  });
});

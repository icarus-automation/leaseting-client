import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SegmentedControl, type SegmentedOption } from './segmented-control';

type View = 'open' | 'done';

@Component({
  imports: [SegmentedControl],
  template: `
    <app-segmented-control
      ariaLabel="Request status"
      [options]="options()"
      [value]="value()"
      [disabled]="disabled()"
      (valueChange)="choose($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly options = signal<SegmentedOption<View>[]>([
    { value: 'open', label: 'Open' },
    { value: 'done', label: 'Done' },
  ]);
  readonly value = signal<View>('open');
  readonly disabled = signal(false);
  readonly chosen: View[] = [];
  /** False for a caller that keeps its old value. */
  accepts = true;

  choose(view: View): void {
    this.chosen.push(view);
    if (this.accepts) this.value.set(view);
  }
}

describe('SegmentedControl', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    await settle();
  });

  afterEach(() => fixture.destroy());

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function toggles(): HTMLElement[] {
    return [...fixture.nativeElement.querySelectorAll('[role="button"]')];
  }

  function pressed(): string[] {
    return toggles().map((toggle) => `${toggle.textContent!.trim()} ${toggle.getAttribute('aria-pressed')}`);
  }

  it('names the group and presses the option matching value', () => {
    const group = fixture.nativeElement.querySelector('[role="group"]');

    expect(group.getAttribute('aria-label')).toBe('Request status');
    expect(pressed()).toEqual(['Open true', 'Done false']);
    expect(toggles().map((toggle) => toggle.getAttribute('tabindex'))).toEqual(['0', '0']);
    expect(toggles().map((toggle) => toggle.getAttribute('aria-disabled'))).toEqual([null, null]);
  });

  it('emits the clicked value and follows the caller', async () => {
    toggles()[1].click();
    await settle();

    expect(host.chosen).toEqual(['done']);
    expect(pressed()).toEqual(['Open false', 'Done true']);

    host.value.set('open');
    await settle();

    expect(pressed()).toEqual(['Open true', 'Done false']);
  });

  it('keeps showing value when the caller does not take the choice', async () => {
    host.accepts = false;

    toggles()[1].click();
    await settle();

    expect(host.chosen).toEqual(['done']);
    expect(pressed()).toEqual(['Open true', 'Done false']);
  });

  it('keeps the chosen option pressed when it is clicked again', async () => {
    toggles()[0].click();
    await settle();

    expect(host.chosen).toEqual([]);
    expect(pressed()).toEqual(['Open true', 'Done false']);
  });

  it.each(['Enter', 'Space'])('chooses an option with %s', async (code) => {
    toggles()[1].dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
    await settle();

    expect(host.chosen).toEqual(['done']);
    expect(pressed()).toEqual(['Open false', 'Done true']);
  });

  it('takes every option out of the tab order and ignores input while disabled', async () => {
    host.disabled.set(true);
    await settle();

    toggles()[1].click();
    toggles()[1].dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true, cancelable: true }));
    await settle();

    expect(host.chosen).toEqual([]);
    expect(pressed()).toEqual(['Open true', 'Done false']);
    expect(toggles().map((toggle) => toggle.getAttribute('tabindex'))).toEqual(['-1', '-1']);
    expect(toggles().map((toggle) => toggle.getAttribute('aria-disabled'))).toEqual(['true', 'true']);

    host.disabled.set(false);
    await settle();

    expect(toggles().map((toggle) => toggle.getAttribute('tabindex'))).toEqual(['0', '0']);
    expect(toggles().map((toggle) => toggle.getAttribute('aria-disabled'))).toEqual([null, null]);
  });

  it('keeps the same button when only its label changes', async () => {
    const done = toggles()[1];

    host.options.set([
      { value: 'open', label: 'Open (3)' },
      { value: 'done', label: 'Done (4)' },
    ]);
    await settle();

    expect(toggles()[1]).toBe(done);
    expect(done.textContent!.trim()).toBe('Done (4)');
    expect(pressed()).toEqual(['Open (3) true', 'Done (4) false']);
  });
});

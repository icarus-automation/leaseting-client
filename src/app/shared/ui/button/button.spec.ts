import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Button, type ButtonSize, type ButtonVariant } from './button';

@Component({
  imports: [Button],
  template: `
    <button type="button" appButton class="ml-auto" [variant]="variant()" [size]="size()" [loading]="loading()">
      <svg></svg>
      <span>Save</span>
    </button>
    <a href="/bills" appButton variant="secondary">Bills</a>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly variant = signal<ButtonVariant>('primary');
  readonly size = signal<ButtonSize>('md');
  readonly loading = signal(false);
}

describe('Button', () => {
  let fixture: ComponentFixture<Host>;

  beforeEach(() => {
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  const button = () => (fixture.nativeElement as HTMLElement).querySelector('button')!;
  const link = () => (fixture.nativeElement as HTMLElement).querySelector('a')!;

  it('is the primary button at the standard height unless told otherwise', () => {
    expect(button().classList).toContain('bg-primary');
    expect(button().classList).toContain('h-9');
  });

  it('keeps the layout classes the host puts on it', () => {
    expect(button().classList).toContain('ml-auto');
  });

  it('swaps the look when the variant and size change', () => {
    fixture.componentInstance.variant.set('danger-quiet');
    fixture.componentInstance.size.set('icon-xs');
    fixture.detectChanges();

    expect(button().classList).not.toContain('bg-primary');
    expect(button().classList).toContain('size-7');
    expect(button().classList).toContain('text-muted');
    expect(button().classList).not.toContain('text-body');
  });

  it('dresses a link as a button and leaves it a link', () => {
    expect(link().getAttribute('href')).toBe('/bills');
    expect(link().classList).toContain('border-border');
  });

  it('shows a spinner while loading, and says it is busy', () => {
    expect(button().querySelector('p-progress-spinner')).toBeNull();
    expect(button().hasAttribute('aria-busy')).toBe(false);

    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();

    expect(button().querySelector('p-progress-spinner')).not.toBeNull();
    expect(button().getAttribute('aria-busy')).toBe('true');
    expect(button().textContent!.trim()).toBe('Save');
  });
});

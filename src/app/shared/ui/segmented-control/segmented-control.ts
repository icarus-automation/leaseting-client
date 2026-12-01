import {
  ChangeDetectionStrategy,
  Component,
  afterRenderEffect,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { SelectButton } from 'primeng/selectbutton';

export interface SegmentedOption<T> {
  value: T;
  label: string;
}

@Component({
  selector: 'app-segmented-control',
  imports: [SelectButton],
  // `optionLabel` is also what PrimeNG tracks buttons by. Pointing it at the value keeps a button,
  // and the keyboard focus on it, when its label changes (a count in a tab).
  template: `
    <p-selectbutton
      optionLabel="value"
      optionValue="value"
      [options]="selectOptions()"
      [allowEmpty]="false"
      [disabled]="disabled()"
      [pt]="passThrough()"
      [attr.aria-label]="ariaLabel()"
      (onChange)="select($event.value)"
    >
      <ng-template #item let-option>{{ option.label }}</ng-template>
    </p-selectbutton>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SegmentedControl<T> {
  readonly options = input.required<readonly SegmentedOption<T>[]>();
  readonly value = input.required<T>();
  readonly ariaLabel = input.required<string>();
  /** Shows the choice without letting it change, e.g. for a role that can only view. */
  readonly disabled = input(false);
  readonly valueChange = output<T>();

  protected readonly selectOptions = computed(() => [...this.options()]);

  /** PrimeNG leaves a disabled toggle in the tab order and never says it is disabled. */
  protected readonly passThrough = computed(() => ({
    pcToggleButton: {
      root: { tabindex: this.disabled() ? -1 : 0, 'aria-disabled': this.disabled() ? 'true' : null },
    },
  }));

  private readonly selectButton = viewChild.required(SelectButton);
  private readonly clicks = signal(0);

  constructor() {
    // PrimeNG moves its own selection on click. Writing `value` back after the render keeps the
    // caller's value the only source of truth, even when the caller keeps the old one.
    afterRenderEffect(() => {
      this.clicks();
      this.selectButton().writeValue(this.value());
    });
  }

  protected select(value: T): void {
    this.clicks.update((count) => count + 1);
    this.valueChange.emit(value);
  }
}

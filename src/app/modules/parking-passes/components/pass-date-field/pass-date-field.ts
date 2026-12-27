import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { type FormControl, ReactiveFormsModule } from '@angular/forms';
import { DatePicker } from 'primeng/datepicker';

import { PIcon } from '../../../../shared/ui/icon/icon';

/**
 * The day a pass was bought or renewed, no later than today. Under it sit the days the
 * month covers, and a warning when that month is already over.
 */
@Component({
  selector: 'app-pass-date-field',
  imports: [DatePicker, PIcon, ReactiveFormsModule],
  template: `
    <div class="flex flex-col gap-1.5">
      <label class="text-[13px] font-medium text-heading" [for]="inputId()">{{ label() }}</label>
      <p-datepicker
        [inputId]="inputId()"
        [formControl]="control()"
        dateFormat="M d, yy"
        appendTo="body"
        styleClass="w-full"
        [showIcon]="true"
        [maxDate]="maxDate()"
        [keepInvalid]="true"
      />
      @if (error(); as message) {
        <p class="text-[12.5px] text-destructive" role="alert">{{ message }}</p>
      }
      <div class="flex flex-col gap-1.5" aria-live="polite">
        @if (coverage(); as text) {
          <p class="text-[12.5px] text-muted tabular-nums">{{ text }}</p>
        }
        @if (warning(); as message) {
          <p
            class="flex items-start gap-1.5 rounded-base border border-[color-mix(in_oklab,var(--warning)_35%,transparent)] bg-muted-warning px-3 py-2 text-[12.5px] text-body"
          >
            <svg pIcon="exclamation-triangle" [size]="13" class="mt-0.5 shrink-0 text-warning" aria-hidden="true"></svg>
            <span>{{ message }}</span>
          </p>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PassDateField {
  readonly control = input.required<FormControl<Date | null>>();
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  /** Today in Manila, as local midnight. */
  readonly maxDate = input.required<Date>();
  readonly error = input<string | null>(null);
  readonly coverage = input<string | null>(null);
  readonly warning = input<string | null>(null);
}

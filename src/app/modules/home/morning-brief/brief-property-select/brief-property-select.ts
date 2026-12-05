import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Select } from 'primeng/select';

import type { MorningBrief } from '../../../../core/morning-brief/morning-brief.types';

/** Switches between properties' briefs. Shows only when there is more than one. */
@Component({
  selector: 'app-brief-property-select',
  imports: [FormsModule, Select],
  template: `
    @if (briefs().length > 1) {
      <p-select
        [inputId]="inputId()"
        [ngModel]="selectedId()"
        (ngModelChange)="selectedChange.emit($event)"
        [options]="options()"
        optionLabel="label"
        optionValue="value"
        ariaLabel="Property"
        appendTo="body"
        styleClass="w-64 max-w-full"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BriefPropertySelect {
  readonly briefs = input.required<readonly MorningBrief[]>();
  readonly selectedId = input<string | null>(null);
  readonly inputId = input('brief-property');
  readonly selectedChange = output<string>();

  /**
   * Once the viewer has opened one property's brief, the ones they haven't say
   * "New". Before that every brief is new, and the card's badge already says so.
   */
  readonly options = computed(() => {
    const briefs = this.briefs();
    const opened = briefs.some((brief) => brief.readAt !== null);
    return briefs.map((brief) => ({
      label: opened && brief.readAt === null ? `${brief.propertyName} · New` : brief.propertyName,
      value: brief.propertyId,
    }));
  });
}

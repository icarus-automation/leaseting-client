import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { StaffMaintenanceRequest } from '../../../../core/models/maintenance-request.types';
import { activityRows } from '../../utils/maintenance-request.util';
import { RequestPhotos } from '../request-photos/request-photos';

/** Who moved the request, when, and what they wrote, every round of it. */
@Component({
  selector: 'app-request-timeline',
  imports: [DatePipe, RequestPhotos],
  host: { class: 'block' },
  template: `
    <ol class="flex flex-col gap-2.5 text-[13px] text-body">
      @for (row of rows(); track $index) {
        <li class="flex flex-col gap-1.5">
          <p>
            {{ row.label }}
            <span class="tabular-nums text-muted">· {{ row.at | date: 'MMM d, y, h:mm a' }}</span>
          </p>
          @if (row.note) {
            <p class="whitespace-pre-line break-words rounded-base bg-surface px-3 py-2 text-[12.5px] leading-relaxed text-body">
              <span class="font-medium text-heading">{{ row.noteLabel }}:</span> {{ row.note }}
            </p>
          }
          @if (row.photoUrls.length > 0) {
            <app-request-photos [urls]="row.photoUrls" [title]="request().title + ', ' + row.label" />
          }
        </li>
      }
    </ol>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestTimeline {
  readonly request = input.required<StaffMaintenanceRequest>();
  readonly rows = computed(() => activityRows(this.request()));
}

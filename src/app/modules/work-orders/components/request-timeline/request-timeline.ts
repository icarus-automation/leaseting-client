import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { StaffMaintenanceRequest } from '../../../../core/models/maintenance-request.types';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { threadRows } from '../../utils/maintenance-request.util';
import { RequestPhotos } from '../request-photos/request-photos';

/** Who moved the request and when, with replies and internal notes in between, oldest first. */
@Component({
  selector: 'app-request-timeline',
  imports: [DatePipe, PIcon, RequestPhotos],
  host: { class: 'block' },
  template: `
    <ol class="flex flex-col gap-2.5 text-[13px] text-body">
      @for (row of rows(); track $index) {
        <li class="flex flex-col gap-1.5">
          @if (row.kind === 'step') {
            <p>
              {{ row.step.label }}
              <span class="tabular-nums text-muted">· {{ row.at | date: 'MMM d, y, h:mm a' }}</span>
            </p>
            @if (row.step.note) {
              <p class="whitespace-pre-line break-words rounded-base bg-surface px-3 py-2 text-[12.5px] leading-relaxed text-body">
                <span class="font-medium text-heading">{{ row.step.noteLabel }}:</span> {{ row.step.note }}
              </p>
            }
            @if (row.step.photoUrls.length > 0) {
              <app-request-photos [urls]="row.step.photoUrls" [title]="request().title + ', ' + row.step.label" />
            }
          } @else {
            <div
              class="flex flex-col gap-1 rounded-base border px-3 py-2"
              [class]="
                row.comment.isInternal
                  ? 'border-[color-mix(in_oklab,var(--warning)_35%,transparent)] bg-muted-warning'
                  : 'border-border bg-background'
              "
            >
              <p class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span class="font-medium text-heading">{{ row.comment.author }}</span>
                <span class="tabular-nums text-muted">· {{ row.at | date: 'MMM d, y, h:mm a' }}</span>
                @if (row.comment.isInternal) {
                  <span class="ml-auto inline-flex items-center gap-1 text-[12px] font-medium text-body">
                    <svg pIcon="lock" [size]="11" aria-hidden="true"></svg>
                    Internal note
                  </span>
                }
              </p>
              <p class="whitespace-pre-line break-words leading-relaxed">{{ row.comment.body }}</p>
            </div>
          }
        </li>
      }
    </ol>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequestTimeline {
  readonly request = input.required<StaffMaintenanceRequest>();
  readonly rows = computed(() => threadRows(this.request()));
}

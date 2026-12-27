import { Component, ChangeDetectionStrategy, computed, input, output } from '@angular/core';
import { Paginator, type PaginatorState } from 'primeng/paginator';

import type { PageMeta } from '../../../core/models/api.types';
import { PIcon } from '../icon/icon';

@Component({
  selector: 'app-pagination',
  imports: [Paginator, PIcon],
  template: `
    @if (meta(); as m) {
      @if (m.total > 0) {
        <nav class="flex items-center justify-between gap-3" aria-label="Pagination">
          <p class="text-[13px] text-muted">
            {{ rangeLabel() }}
          </p>
          <p-paginator
            #paginator
            class="flex-nowrap"
            [first]="first()"
            [rows]="m.limit"
            [totalRecords]="totalRecords()"
            [showPageLinks]="false"
            [showFirstLastIcon]="false"
            [showCurrentPageReport]="true"
            [currentPageReportTemplate]="'Page ' + m.page + ' of ' + m.lastPage"
            (onPageChange)="onPageChange($event, paginator)"
          >
            <ng-template #previouspagelinkicon>
              <svg pIcon="chevron-left" [size]="12" aria-hidden="true"></svg>
              <span>Prev</span>
            </ng-template>
            <ng-template #nextpagelinkicon>
              <span>Next</span>
              <svg pIcon="chevron-right" [size]="12" aria-hidden="true"></svg>
            </ng-template>
          </p-paginator>
        </nav>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pagination {
  readonly meta = input.required<PageMeta | null>();
  /** What the rows are, when the table around it doesn't say: "1-25 of 412 tenants". */
  readonly noun = input('');
  /** The 1-based page the user asked for. */
  readonly pageChange = output<number>();

  /** Paginator counts from 0: the index of the first row on `meta.page`. */
  protected readonly first = computed(() => {
    const m = this.meta();
    return m ? (m.page - 1) * m.limit : 0;
  });

  /**
   * A page can sit past the end, e.g. after its last row was removed. Paginator would then jump
   * back and emit on its own, so the total is stretched to keep that page in range.
   */
  protected readonly totalRecords = computed(() => Math.max(this.meta()?.total ?? 0, this.first() + 1));

  readonly rangeLabel = computed(() => {
    const m = this.meta();
    if (!m) return '';
    const from = (m.page - 1) * m.limit + 1;
    const to = Math.min(m.page * m.limit, m.total);
    return `${from}-${to} of ${m.total} ${this.noun()}`.trimEnd();
  });

  protected onPageChange(event: PaginatorState, paginator: Paginator): void {
    // Paginator moves itself on click. Put it back so `meta` stays the only source of truth:
    // a page that is still loading, or failed, must not shift the next Prev or Next.
    paginator.first = this.first();
    this.pageChange.emit((event.page ?? 0) + 1);
  }
}

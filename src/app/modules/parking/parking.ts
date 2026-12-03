import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { PIcon } from '@primeicons/angular/p-icon';
import { Select } from 'primeng/select';
import { catchError, forkJoin, interval, map, of } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/models/api.types';
import type {
  ParkingOverviewSession,
  ParkingOverviewShift,
  ParkingOverviewSummary,
} from '../../core/models/parking-overview.types';
import type { ParkingTerminalResponse } from '../../core/models/parking-terminal.types';
import type { PropertyListItem } from '../../core/models/property.types';
import { PhpCurrencyPipe, formatPhp } from '../../shared/pipes/php-currency-pipe';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { ErrorBanner } from '../../shared/ui/error-banner/error-banner';
import { ReasonDialog } from '../../shared/ui/reason-dialog/reason-dialog';
import { SegmentedControl } from '../../shared/ui/segmented-control/segmented-control';
import type { SegmentedOption } from '../../shared/ui/segmented-control/segmented-control';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { ParkingTerminalsService } from '../settings/services/parking-terminals.service';
import { PropertiesService } from '../properties/services/properties.service';
import { ParkedTable } from './components/parked-table/parked-table';
import { ParkingActivityTable } from './components/parking-activity-table/parking-activity-table';
import { ShiftCashList } from './components/shift-cash-list/shift-cash-list';
import { ParkingOverviewService } from './services/parking-overview.service';
import { varianceLabel } from './utils/parking-overview.util';

type OverviewTab = 'in-park' | 'activity' | 'cash';

type SummaryCounter = 'inParkCount' | 'voidsToday' | 'shiftsPendingConfirm';

const ALL = 'all';

const ELAPSED_TICK_MS = 30_000;

const IN_PARK_LIMIT = 200;
const ACTIVITY_LIMIT = 50;

@Component({
  selector: 'app-parking',
  imports: [
    FormsModule,
    PIcon,
    Select,
    PhpCurrencyPipe,
    ErrorBanner,
    ReasonDialog,
    SegmentedControl,
    Skeleton,
    ParkedTable,
    ParkingActivityTable,
    ShiftCashList,
  ],
  templateUrl: './parking.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Parking {
  private readonly overviewApi = inject(ParkingOverviewService);
  private readonly propertiesApi = inject(PropertiesService);
  private readonly terminalsApi = inject(ParkingTerminalsService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(MessageService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly canVoid = computed(() => this.auth.can('parking:void'));
  readonly canConfirm = computed(() => this.auth.can('parking:confirm_shift'));

  readonly properties = signal<PropertyListItem[]>([]);
  readonly terminals = signal<ParkingTerminalResponse[]>([]);
  readonly propertyId = signal<string>(ALL);
  readonly terminalId = signal<string>(ALL);
  readonly plateQuery = signal('');

  readonly tab = signal<OverviewTab>('in-park');
  readonly summary = signal<ParkingOverviewSummary | null>(null);
  readonly inPark = signal<ParkingOverviewSession[]>([]);
  readonly activity = signal<ParkingOverviewSession[]>([]);
  readonly shifts = signal<ParkingOverviewShift[]>([]);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);

  readonly voidTarget = signal<ParkingOverviewSession | null>(null);
  readonly voidDialogVisible = signal(false);
  readonly voidHeading = computed(() => {
    const plate = this.voidTarget()?.plateNumber;
    return plate ? `Void ${plate}` : 'Void stay';
  });

  readonly now = signal(Date.now());

  readonly activityLimit = ACTIVITY_LIMIT;
  readonly inParkCapped = computed(() => this.inPark().length >= IN_PARK_LIMIT);

  readonly propertyOptions = computed(() => [
    { label: 'All properties', value: ALL },
    ...this.properties().map((property) => ({ label: property.name, value: property.id })),
  ]);

  readonly terminalOptions = computed(() => {
    const propertyId = this.propertyId();
    const scoped = this.terminals().filter(
      (terminal) => propertyId === ALL || terminal.propertyId === propertyId,
    );
    return [
      { label: 'All terminals', value: ALL },
      ...scoped.map((terminal) => ({
        label: propertyId === ALL ? `${terminal.name} · ${terminal.propertyName}` : terminal.name,
        value: terminal.id,
      })),
    ];
  });

  readonly tabs = computed<SegmentedOption<OverviewTab>[]>(() => {
    const pending = this.summary()?.shiftsPendingConfirm ?? 0;
    return [
      { value: 'in-park', label: 'In park' },
      { value: 'activity', label: 'Recent activity' },
      { value: 'cash', label: pending > 0 ? `Shift cash (${pending})` : 'Shift cash' },
    ];
  });

  readonly visibleInPark = computed(() => {
    const query = this.plateQuery().trim().toUpperCase();
    if (!query) return this.inPark();
    return this.inPark().filter((session) => session.plateNumber.toUpperCase().includes(query));
  });

  constructor() {
    this.loadFilters();

    interval(ELAPSED_TICK_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.now.set(Date.now()));
  }

  onPropertyChange(value: string): void {
    this.propertyId.set(value);
    const stillVisible = this.terminalOptions().some((option) => option.value === this.terminalId());
    if (!stillVisible) this.terminalId.set(ALL);
    this.load();
  }

  onTerminalChange(value: string): void {
    this.terminalId.set(value);
    this.load();
  }

  onTabChange(tab: OverviewTab): void {
    this.tab.set(tab);
  }

  openVoidDialog(session: ParkingOverviewSession): void {
    this.voidTarget.set(session);
    this.voidDialogVisible.set(true);
  }

  confirmVoid(reason: string): void {
    const session = this.voidTarget();
    if (!session) return;
    this.busyId.set(session.id);
    this.overviewApi
      .voidSession(session.id, reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (voided) => {
          this.busyId.set(null);
          this.voidTarget.set(null);
          this.inPark.update((rows) => rows.filter((row) => row.id !== voided.id));
          this.activity.update((rows) => [voided, ...rows]);
          this.bumpSummary({ inParkCount: -1, voidsToday: 1 });
          this.toast.add({
            severity: 'success',
            summary: 'Stay voided',
            detail: `${voided.plateNumber} is off the floor. The original record is kept.`,
          });
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Void failed',
            detail: apiErrorMessage(error, 'Could not void this stay.'),
          });
          this.load();
        },
      });
  }

  askConfirmShift(shift: ParkingOverviewShift): void {
    this.confirm.proceed({
      header: 'Confirm shift cash',
      message:
        `${shift.attendantName} at ${shift.terminalName} declared ` +
        `${peso(shift.declaredCash)} against ${peso(shift.expectedCash)} expected ` +
        `(${varianceLabel(shift.variance).toLowerCase()}). ` +
        'Confirming records your sign-off. Neither figure changes.',
      acceptLabel: 'Confirm',
      onAccept: () => this.confirmShift(shift),
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    const scope = this.scope();

    forkJoin({
      summary: this.overviewApi.summary(scope),
      inPark: this.overviewApi.sessions({ ...scope, view: 'IN_PARK', limit: IN_PARK_LIMIT }),
      activity: this.overviewApi.sessions({ ...scope, view: 'ACTIVITY', limit: ACTIVITY_LIMIT }),
      shifts: this.overviewApi.shifts({ ...scope, status: 'DECLARED' }),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ summary, inPark, activity, shifts }) => {
          this.summary.set(summary);
          this.inPark.set(inPark);
          this.activity.set(activity);
          this.shifts.set(shifts);
          this.now.set(Date.now());
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load the parking floor.'));
        },
      });
  }

  private confirmShift(shift: ParkingOverviewShift): void {
    this.busyId.set(shift.id);
    this.overviewApi
      .confirmShift(shift.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (confirmed) => {
          this.busyId.set(null);
          this.shifts.update((rows) => rows.filter((row) => row.id !== confirmed.id));
          this.bumpSummary({ shiftsPendingConfirm: -1 });
          this.toast.add({
            severity: 'success',
            summary: 'Shift confirmed',
            detail: `${confirmed.attendantName}'s cash at ${confirmed.terminalName} is signed off.`,
          });
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'Confirm failed',
            detail: apiErrorMessage(error, 'Could not confirm this shift.'),
          });
          this.load();
        },
      });
  }

  private scope(): { propertyId?: string; terminalId?: string } {
    const propertyId = this.propertyId();
    const terminalId = this.terminalId();
    return {
      ...(propertyId !== ALL && { propertyId }),
      ...(terminalId !== ALL && { terminalId }),
    };
  }

  private bumpSummary(delta: Partial<Record<SummaryCounter, number>>): void {
    this.summary.update((current) => {
      if (!current) return current;
      const next = { ...current };
      for (const [key, amount] of Object.entries(delta) as [SummaryCounter, number][]) {
        next[key] = Math.max(0, next[key] + amount);
      }
      return next;
    });
  }

  /** Property names are optional. A 403 on that list must not blank the floor. */
  private loadFilters(): void {
    const properties = this.auth.can('properties:view')
      ? this.propertiesApi.list(1, 50).pipe(
          map((page) => page.data),
          catchError(() => of<PropertyListItem[]>([])),
        )
      : of<PropertyListItem[]>([]);

    forkJoin({
      properties,
      terminals: this.terminalsApi.list(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ properties: propertyRows, terminals }) => {
          this.properties.set(propertyRows);
          this.terminals.set(terminals);
          this.load();
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(error, 'Could not load properties and terminals.'));
        },
      });
  }
}

function peso(amount: string | null): string {
  return amount === null ? 'nothing' : formatPhp(amount);
}

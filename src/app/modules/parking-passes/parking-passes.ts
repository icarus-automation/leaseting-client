import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { type Observable, debounceTime, of } from 'rxjs';
import { MessageService, type MenuItem } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { Select } from 'primeng/select';

import { AuthService } from '../../core/auth/auth.service';
import { type PageMeta, apiErrorMessage } from '../../core/models/api.types';
import type { ParkingPassListItem, SellPassProperty } from '../../core/models/parking-pass.types';
import { PhpCurrencyPipe } from '../../shared/pipes/php-currency-pipe';
import { Button } from '../../shared/ui/button/button';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { ErrorBanner } from '../../shared/ui/error-banner/error-banner';
import { PIcon } from '../../shared/ui/icon/icon';
import { Pagination } from '../../shared/ui/pagination/pagination';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { ConfirmService } from '../../shared/ui/confirm/confirm.service';
import { formatPhp } from '../../shared/pipes/php-currency-pipe';
import { showPopupMenu } from '../../shared/utils/popup-menu.util';
import { PropertiesService } from '../properties/services/properties.service';
import { ChangePlateDialog } from './components/change-plate-dialog/change-plate-dialog';
import { EndPassDialog } from './components/end-pass-dialog/end-pass-dialog';
import { RefundPassDialog } from './components/refund-pass-dialog/refund-pass-dialog';
import { RenewPassDialog } from './components/renew-pass-dialog/renew-pass-dialog';
import { SellPassDialog } from './components/sell-pass-dialog/sell-pass-dialog';
import { ParkingPassesService } from './services/parking-passes.service';
import {
  canBillByHand,
  dueBills,
  dueBillsLabel,
  formatPaidDay,
  formatPassDay,
  isLinked,
  passStatus,
  reviewReasonLabel,
  waitingBill,
} from './utils/parking-pass.util';

const PASSES_PER_PAGE = 50;

@Component({
  selector: 'app-parking-passes',
  imports: [
    Button,
    ReactiveFormsModule,
    RouterLink,
    PIcon,
    Menu,
    Select,
    PhpCurrencyPipe,
    EmptyState,
    ErrorBanner,
    Pagination,
    Skeleton,
    StatusBadge,
    SellPassDialog,
    RenewPassDialog,
    ChangePlateDialog,
    EndPassDialog,
    RefundPassDialog,
  ],
  templateUrl: './parking-passes.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParkingPasses {
  private readonly passes = inject(ParkingPassesService);
  private readonly propertiesApi = inject(PropertiesService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly overflowMenu = viewChild.required<Menu>('overflowMenu');
  private loadSeq = 0;

  readonly canSell = computed(() => this.auth.can('parking_passes:sell'));
  readonly canAdminister = computed(() => this.auth.can('parking_passes:administer'));
  readonly canViewLeases = computed(() => this.auth.can('leases:view'));
  readonly canViewBills = computed(() => this.auth.can('bills:view'));
  readonly busyPassId = signal<string | null>(null);

  readonly items = signal<ParkingPassListItem[] | null>(null);
  private readonly meta = signal<PageMeta | null>(null);
  /** For the pager, which is hidden while every pass fits on one page. */
  readonly pageMeta = computed(() => {
    const meta = this.meta();
    return meta && meta.lastPage > 1 ? meta : null;
  });
  /** The page asked for last, which Retry and a reload after an action ask for again. */
  private page = 1;
  /** True while another page or filter loads over the rows on screen. */
  readonly refreshing = signal(false);
  readonly properties = signal<SellPassProperty[]>([]);
  readonly error = signal<string | null>(null);
  readonly loading = computed(() => this.items() === null && this.error() === null);

  readonly propertyControl = new FormControl('', { nonNullable: true });
  readonly plateControl = new FormControl('', { nonNullable: true });
  readonly propertyOptions = computed(() => [
    { label: 'All properties', value: '' },
    ...this.properties().map((property) => ({ label: property.name, value: property.id })),
  ]);

  readonly sellVisible = signal(false);
  readonly renewVisible = signal(false);
  readonly plateVisible = signal(false);
  readonly endVisible = signal(false);
  readonly refundVisible = signal(false);
  readonly actionPass = signal<ParkingPassListItem | null>(null);
  readonly overflowForId = signal<string | null>(null);
  readonly overflowItems = signal<MenuItem[]>([]);

  constructor() {
    this.filterProperties()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (rows) => this.properties.set(rows),
        error: () => undefined,
      });
    this.propertyControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.applyFilters());
    this.plateControl.valueChanges.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.applyFilters());
    this.load();
  }

  /**
   * The property filter's choices. A seller without View properties gets the
   * properties they can sell at; anyone else without it keeps All properties
   * only, instead of a forbidden request on every visit.
   */
  private filterProperties(): Observable<SellPassProperty[]> {
    if (this.auth.can('properties:view')) return this.propertiesApi.listAll();
    if (this.canSell()) return this.passes.sellProperties();
    return of([]);
  }

  /** A new filter starts at page 1. Reloading after an action stays on the page the pass is on. */
  private applyFilters(): void {
    this.page = 1;
    this.load();
  }

  /** Opens a page, and brings the top of the list back into view: the pager sits under it. */
  openPage(page: number, list: HTMLElement): void {
    this.page = page;
    this.load(() => afterNextRender(() => list.scrollIntoView?.({ block: 'start' }), { injector: this.injector }));
  }

  load(onLoaded?: () => void): void {
    const seq = ++this.loadSeq;
    this.error.set(null);
    this.refreshing.set(true);
    this.passes
      .list({
        page: this.page,
        limit: PASSES_PER_PAGE,
        propertyId: this.propertyControl.value || undefined,
        plate: this.plateControl.value.trim() || undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ data, meta }) => {
          if (seq !== this.loadSeq) return;
          // The list got shorter since the page was opened, so the last page is shown instead.
          if (data.length === 0 && meta.lastPage < this.page) {
            this.page = meta.lastPage;
            this.load(onLoaded);
            return;
          }
          this.refreshing.set(false);
          this.items.set(data);
          this.meta.set(meta);
          onLoaded?.();
        },
        error: (error: unknown) => {
          if (seq !== this.loadSeq) return;
          this.refreshing.set(false);
          this.items.update((current) => current ?? []);
          this.error.set(apiErrorMessage(error, 'Could not load parking passes.'));
        },
      });
  }

  day(iso: string): string {
    return formatPassDay(iso);
  }

  status(pass: ParkingPassListItem) {
    return passStatus(pass);
  }

  readonly paidDay = formatPaidDay;

  linked(pass: ParkingPassListItem): boolean {
    return isLinked(pass);
  }

  nextBill(pass: ParkingPassListItem) {
    return waitingBill(pass);
  }

  dueBills(pass: ParkingPassListItem) {
    return dueBills(pass);
  }

  readonly dueBillsLabel = dueBillsLabel;

  flaggedBills(pass: ParkingPassListItem) {
    return pass.openBills.filter((bill) => bill.needsReview);
  }

  reviewReason(reason: Parameters<typeof reviewReasonLabel>[0]): string {
    return reviewReasonLabel(reason);
  }

  openOverflow(event: Event, pass: ParkingPassListItem): void {
    const items: MenuItem[] = [];
    if (this.canSell() && !pass.endedAt) {
      items.push({ label: 'Renew', command: () => this.openRenew(pass) });
    }
    if (this.canAdminister() && !pass.endedAt && isLinked(pass)) {
      items.push({
        label: pass.autoRenew ? 'Turn off auto-renew' : 'Turn on auto-renew',
        command: () => this.toggleAutoRenew(pass),
      });
    }
    if (this.canAdminister() && canBillByHand(pass)) {
      items.push({ label: 'Bill next month', command: () => this.billNextMonth(pass) });
    }
    if (this.canAdminister() && !pass.endedAt) {
      items.push({ label: 'Change plate', command: () => this.openPlate(pass) });
      if (pass.cardUid) items.push({ label: 'Unlink card', command: () => this.confirmUnlinkCard(pass) });
      items.push({ label: 'End pass', styleClass: 'row-overflow-danger', command: () => this.openEnd(pass) });
    }
    if (this.canAdminister() && pass.hasUnrefundedPayment) {
      items.push({ label: 'Refund', command: () => this.openRefund(pass) });
    }
    this.overflowItems.set(items);
    this.overflowForId.set(pass.id);
    showPopupMenu(this.overflowMenu(), event, items);
  }

  hasActions(pass: ParkingPassListItem): boolean {
    if (!pass.endedAt && (this.canSell() || this.canAdminister())) return true;
    return this.canAdminister() && pass.hasUnrefundedPayment;
  }

  /** Turning auto-renew off cancels a next-month bill that is not due yet, so it asks first when one is there. */
  toggleAutoRenew(pass: ParkingPassListItem): void {
    if (!pass.autoRenew) {
      this.saveAutoRenew(pass, true);
      return;
    }
    const bill = waitingBill(pass);
    if (!bill) {
      this.saveAutoRenew(pass, false);
      return;
    }
    this.confirm.danger({
      header: 'Turn off auto-renew?',
      message:
        `${pass.plateDisplay} will not renew automatically, and its next bill of ${formatPhp(bill.balance)} ` +
        `due ${formatPassDay(bill.dueDate)} is cancelled. Bills already due stay owed, and one with a payment stays open for review.`,
      acceptLabel: 'Turn off auto-renew',
      onAccept: () => this.saveAutoRenew(pass, false),
    });
  }

  billNextMonth(pass: ParkingPassListItem): void {
    this.busyPassId.set(pass.id);
    this.passes
      .billNextMonth(pass.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busyPassId.set(null);
          const bill = updated.openBills.find((candidate) => !candidate.needsReview);
          this.toast.add({
            severity: 'success',
            summary: 'Next month billed',
            detail: bill ? `${formatPhp(bill.amount)} due ${formatPassDay(bill.dueDate)}` : undefined,
          });
          this.load();
        },
        error: (error: unknown) => this.failAction(error, 'Could not bill the next month.'),
      });
  }

  confirmUnlinkCard(pass: ParkingPassListItem): void {
    this.confirm.danger({
      header: 'Unlink card?',
      message:
        `Card ${pass.cardUid} stops working for ${pass.plateDisplay}. The pass stays, its plate still works, ` +
        'and the card can be linked to another pass at the terminal.',
      acceptLabel: 'Unlink card',
      onAccept: () => this.unlinkCard(pass),
    });
  }

  private unlinkCard(pass: ParkingPassListItem): void {
    this.busyPassId.set(pass.id);
    this.passes
      .unlinkCard(pass.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyPassId.set(null);
          this.toast.add({ severity: 'success', summary: 'Card unlinked', detail: pass.plateDisplay });
          this.load();
        },
        error: (error: unknown) => this.failAction(error, 'Could not unlink the card.'),
      });
  }

  private saveAutoRenew(pass: ParkingPassListItem, autoRenew: boolean): void {
    this.busyPassId.set(pass.id);
    this.passes
      .setAutoRenew(pass.id, autoRenew)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyPassId.set(null);
          this.toast.add({ severity: 'success', summary: autoRenew ? 'Auto-renew on' : 'Auto-renew off' });
          this.load();
        },
        error: (error: unknown) => this.failAction(error, 'Could not change auto-renew.'),
      });
  }

  private failAction(error: unknown, fallback: string): void {
    this.busyPassId.set(null);
    this.toast.add({ severity: 'error', summary: apiErrorMessage(error, fallback) });
  }

  openRenew(pass: ParkingPassListItem): void {
    this.actionPass.set(pass);
    this.renewVisible.set(true);
  }

  openPlate(pass: ParkingPassListItem): void {
    this.actionPass.set(pass);
    this.plateVisible.set(true);
  }

  openEnd(pass: ParkingPassListItem): void {
    this.actionPass.set(pass);
    this.endVisible.set(true);
  }

  openRefund(pass: ParkingPassListItem): void {
    this.actionPass.set(pass);
    this.refundVisible.set(true);
  }

  onSold(): void {
    this.toast.add({ severity: 'success', summary: 'Pass sold' });
    this.load();
  }

  onRenewed(): void {
    this.toast.add({ severity: 'success', summary: 'Pass renewed' });
    this.load();
  }

  onPlateChanged(): void {
    this.toast.add({ severity: 'success', summary: 'Plate updated' });
    this.load();
  }

  onEnded(): void {
    this.toast.add({ severity: 'success', summary: 'Pass ended' });
    this.load();
  }

  onRefunded(): void {
    this.toast.add({ severity: 'success', summary: 'Refund recorded' });
    this.load();
  }
}

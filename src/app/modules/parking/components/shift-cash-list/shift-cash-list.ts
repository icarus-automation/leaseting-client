import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';

import type { ParkingOverviewShift } from '../../../../core/models/parking-overview.types';
import { PhpCurrencyPipe } from '../../../../shared/pipes/php-currency-pipe';
import { Button } from '../../../../shared/ui/button/button';
import { EmptyState } from '../../../../shared/ui/empty-state/empty-state';
import { PIcon } from '../../../../shared/ui/icon/icon';
import { varianceLabel, varianceState } from '../../utils/parking-overview.util';

@Component({
  selector: 'app-shift-cash-list',
  imports: [Button, DatePipe, PIcon, PhpCurrencyPipe, EmptyState],
  templateUrl: './shift-cash-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShiftCashList {
  readonly shifts = input.required<ParkingOverviewShift[]>();
  readonly showProperty = input(false);
  readonly canVerify = input(false);
  readonly busyId = input<string | null>(null);

  readonly verifyRequested = output<ParkingOverviewShift>();

  readonly varianceLabel = varianceLabel;
  readonly varianceState = varianceState;

  varianceClass(variance: string | null): string {
    switch (varianceState(variance)) {
      case 'balanced':
        return 'text-success';
      case 'pending':
        return 'text-muted';
      default:
        return 'text-destructive';
    }
  }
}

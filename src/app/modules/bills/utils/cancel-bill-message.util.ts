import { format } from 'date-fns';

import type { BillDetail, BillListItem } from '../../../core/models/bill.types';
import { formatPhp } from '../../../shared/pipes/php-currency-pipe';
import { billName } from '../../../shared/utils/bill-name.util';
import { billSourceOf } from '../../../shared/utils/bill-source.util';
import { parseApiDate } from '../../../shared/utils/date.util';

/** Names the bill about to be cancelled, and what happens to it. */
export function cancelBillMessage(bill: BillListItem | BillDetail): string {
  const { resident, unit } = billSourceOf(bill);
  const due = format(parseApiDate(bill.dueDate), 'MMM d, yyyy');
  return `${billName(bill)} of ${formatPhp(bill.amount)} for ${resident.firstName} ${resident.lastName}, Unit ${unit.unitNo}, due ${due}. It stays on record as Cancelled with your reason, and is no longer owed.`;
}

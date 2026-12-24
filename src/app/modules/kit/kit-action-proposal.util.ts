import { BILL_TYPE_LABELS, type BillType } from '../../core/models/enums';
import type {
  KitActionProposal,
  KitActionProposalStatus,
  KitBillProposal,
  KitBillProposalKind,
} from './kit-chat.types';
import { RECORD_ID } from './kit-entity.util';

const STATUSES: readonly KitActionProposalStatus[] = ['PENDING', 'CONFIRMED', 'CANCELLED'];
const BILL_KINDS: readonly KitBillProposalKind[] = ['LEASE', 'DEPOSIT', 'OWNERSHIP'];

const AMOUNT = /^\d+(?:\.\d{1,2})?$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A reply's proposals as the API sent them. Missing before the API had them.
 * One of a type this app does not know, or with a part of its bill unreadable,
 * is left out: a card must never ask someone to confirm what it cannot show.
 */
export function readActionProposals(value: unknown): KitActionProposal[] {
  if (!Array.isArray(value)) return [];
  return value.map(readProposal).filter((proposal): proposal is KitActionProposal => proposal !== null);
}

function readProposal(entry: unknown): KitActionProposal | null {
  const proposal = asRecord(entry);
  if (!proposal || proposal['type'] !== 'CREATE_BILL') return null;

  const id = readId(proposal['id']);
  const status = STATUSES.find((known) => known === proposal['status']);
  const bill = readBill(proposal['bill']);
  if (!id || !status || !bill) return null;

  return {
    id,
    type: 'CREATE_BILL',
    status,
    bill,
    billId: readId(proposal['billId']),
    createdAt: readText(proposal['createdAt']) ?? '',
    confirmedAt: readText(proposal['confirmedAt']),
    cancelledAt: readText(proposal['cancelledAt']),
  };
}

function readBill(value: unknown): KitBillProposal | null {
  const bill = asRecord(value);
  const tenant = asRecord(bill?.['tenant']);
  const unit = asRecord(bill?.['unit']);
  const property = asRecord(bill?.['property']);
  if (!bill || !tenant || !unit || !property) return null;

  const kind = BILL_KINDS.find((known) => known === bill['kind']);
  const type = readBillType(bill['type']);
  const label = readText(bill['label']);
  const amount = readText(bill['amount']);
  const dueDate = readText(bill['dueDate']);
  if (!kind || !type || !label) return null;
  if (!amount || !AMOUNT.test(amount) || !dueDate || !DAY.test(dueDate)) return null;

  const tenantId = readId(tenant['id']);
  const tenantName = readText(tenant['name']);
  const unitId = readId(unit['id']);
  const unitNo = readText(unit['unitNo']);
  const propertyId = readId(property['id']);
  const propertyName = readText(property['name']);
  if (!tenantId || !tenantName || !unitId || !unitNo || !propertyId || !propertyName) return null;

  return {
    kind,
    leaseId: readId(bill['leaseId']),
    ownershipId: readId(bill['ownershipId']),
    chargeItemId: readId(bill['chargeItemId']),
    type,
    label,
    amount,
    dueDate,
    notes: readText(bill['notes']),
    tenant: { id: tenantId, name: tenantName },
    unit: { id: unitId, unitNo },
    property: { id: propertyId, name: propertyName },
  };
}

function readBillType(value: unknown): BillType | null {
  return typeof value === 'string' && Object.hasOwn(BILL_TYPE_LABELS, value) ? (value as BillType) : null;
}

function readId(value: unknown): string | null {
  return typeof value === 'string' && RECORD_ID.test(value) ? value : null;
}

function readText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

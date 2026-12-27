
import type { ReportPermission } from '../../core/auth/permissions';
import type { IconName } from '../../shared/ui/icon/icon-set';

export type ReportGroupKey =
  | 'business-overview'
  | 'revenue'
  | 'receivables'
  | 'deposits'
  | 'portfolio'
  | 'utilities'
  | 'documents'
  | 'parking';

export interface ReportGroup {
  key: ReportGroupKey;
  label: string;
  description: string;
}

export interface ReportEntry {
  key: string;
  title: string;
  summary: string;
  group: ReportGroupKey;
  icon: IconName;
  route: string | null;
  /** An available report opens with any one of these. A report still to come has none. */
  permissions?: ReportPermission[];
  blockedBy?: string;
  keywords: string;
}

export const REPORT_GROUPS: ReportGroup[] = [
  {
    key: 'business-overview',
    label: 'Business Overview',
    description: 'Collections, occupancy, and overdue totals.',
  },
  {
    key: 'revenue',
    label: 'Revenue',
    description: 'Charges raised and payments received.',
  },
  {
    key: 'receivables',
    label: 'Receivables',
    description: 'Unpaid bills and overdue aging.',
  },
  {
    key: 'deposits',
    label: 'Deposits',
    description: 'Refundable money held for tenants. A liability, kept out of revenue.',
  },
  {
    key: 'portfolio',
    label: 'Portfolio & Leases',
    description: 'Units, occupancy, and lease dates.',
  },
  {
    key: 'utilities',
    label: 'Utilities',
    description: 'Meter readings, consumption, and billing runs.',
  },
  {
    key: 'documents',
    label: 'Documents & Audit',
    description: 'SOAs issued and who generated them.',
  },
  {
    key: 'parking',
    label: 'Parking',
    description: 'Paid exits, shift cash, voids, and monthly passes.',
  },
];

export const REPORT_ENTRIES: ReportEntry[] = [
  {
    key: 'portfolio-overview',
    title: 'Portfolio Overview',
    summary: 'Collections, overdue aging, and occupancy across properties.',
    group: 'business-overview',
    icon: 'chart-bar',
    route: 'portfolio-overview',
    permissions: ['reports:view_collections', 'reports:view_aging', 'reports:view_occupancy'],
    keywords: 'dashboard summary kpi collections occupancy aging analytics',
  },
  {
    key: 'profit-and-loss',
    title: 'Profit & Loss',
    summary: 'Income minus costs for a period, by property and for the portfolio.',
    group: 'business-overview',
    icon: 'chart-line',
    route: null,
    blockedBy: 'Expenses',
    keywords: 'p&l pnl income statement earnings net profit loss',
  },
  {
    key: 'cash-flow',
    title: 'Cash Flow Summary',
    summary: 'Cash in and cash out by month, with the closing balance.',
    group: 'business-overview',
    icon: 'money-bill',
    route: null,
    blockedBy: 'Expenses',
    keywords: 'cashflow liquidity in out net movement',
  },
  {
    key: 'owner-statement',
    title: 'Owner Statement',
    summary: 'Owner income, costs, and management fee for a period.',
    group: 'business-overview',
    icon: 'briefcase',
    route: null,
    blockedBy: 'Expenses, Owners',
    keywords: 'landlord remittance disbursement payout fee',
  },

  {
    key: 'revenue-by-resident',
    title: 'Revenue by Tenant',
    summary: 'Charges and payments in a period, grouped by tenant.',
    group: 'revenue',
    icon: 'users',
    route: 'revenue-by-resident',
    permissions: ['reports:view_revenue'],
    keywords: 'revenue by tenant sales by customer details customer transactions billed collected ledger',
  },
  {
    key: 'rent-roll',
    title: 'Rent Roll',
    summary: 'Active leases with contracted rent, next due date, and outstanding balance.',
    group: 'revenue',
    icon: 'list',
    route: null,
    keywords: 'active leases schedule contracted rent tenancy roll',
  },
  {
    key: 'bill-register',
    title: 'Bill Register',
    summary: 'Every bill raised, in order, for audit.',
    group: 'revenue',
    icon: 'file-edit',
    route: null,
    keywords: 'transaction details journal charges raised invoices audit',
  },
  {
    key: 'payment-register',
    title: 'Payment Register',
    summary: 'Every payment received, with method, reference, and receipt.',
    group: 'revenue',
    icon: 'wallet',
    route: null,
    keywords: 'collections received cash gcash bank transfer receipts',
  },
  {
    key: 'deposits-held',
    title: 'Deposits Held',
    summary: 'Refundable deposits still held, per tenant and lease, as of a date.',
    group: 'deposits',
    icon: 'lock',
    route: 'deposits-held',
    permissions: ['reports:view_deposits'],
    keywords: 'security deposit key bond liability refundable held refund',
  },

  {
    key: 'ar-aging-summary',
    title: 'AR Aging',
    summary: 'Outstanding balances by tenant, split by days overdue.',
    group: 'receivables',
    icon: 'chart-pie',
    route: 'ar-aging-summary',
    permissions: ['reports:view_aging'],
    keywords: 'ar aging accounts receivable buckets summary by tenant arrears who owes 1-30 31-60 61-90 90+',
  },
  {
    key: 'ar-aging-detail',
    title: 'Unpaid Bills',
    summary: 'Open bills with days overdue and amount still due.',
    group: 'receivables',
    icon: 'exclamation-circle',
    route: 'ar-aging-detail',
    permissions: ['reports:view_aging'],
    keywords: 'ar aging detail accounts receivable overdue arrears past due buckets worklist chase list',
  },
  {
    key: 'delinquency',
    title: 'Delinquency',
    summary: 'Tenants with repeat overdue bills, and reminders already sent.',
    group: 'receivables',
    icon: 'bell',
    route: 'delinquency',
    permissions: ['reports:view_delinquency'],
    keywords: 'delinquency late payers sms reminder ladder escalation collections chase repeat offenders',
  },

  {
    key: 'occupancy-by-property',
    title: 'Occupancy by Property',
    summary: 'Occupied vs vacant units per property, over time.',
    group: 'portfolio',
    icon: 'building',
    route: null,
    keywords: 'vacancy rate utilization filled units',
  },
  {
    key: 'vacant-units',
    title: 'Vacant Units',
    summary: 'Vacant units, days vacant, and asking rent.',
    group: 'portfolio',
    icon: 'home',
    route: null,
    keywords: 'available empty unleased downtime days vacant',
  },
  {
    key: 'lease-expirations',
    title: 'Lease Expirations',
    summary: 'Leases ending in the next 30, 60, or 90 days.',
    group: 'portfolio',
    icon: 'calendar',
    route: null,
    keywords: 'renewals expiring ending term rollover',
  },
  {
    key: 'resident-directory',
    title: 'Tenant Directory',
    summary: 'Current tenants with unit, contact details, and lease dates.',
    group: 'portfolio',
    icon: 'id-card',
    route: null,
    keywords: 'current tenants contact list roster assignment who lives where',
  },
  {
    key: 'move-in-move-out',
    title: 'Move-ins & Move-outs',
    summary: 'Move-ins, move-outs, and days a unit stayed vacant.',
    group: 'portfolio',
    icon: 'sign-in',
    route: null,
    keywords: 'turnover churn onboarding pipeline move out turnaround',
  },

  {
    key: 'utility-consumption',
    title: 'Utility Consumption by Unit',
    summary: 'Meter readings and consumption per unit, month over month.',
    group: 'utilities',
    icon: 'bolt',
    route: null,
    keywords: 'electricity water meter reading kwh usage submeter',
  },
  {
    key: 'utility-run-summary',
    title: 'Utility Billing Run Summary',
    summary: 'What each billing run charged, including the handling fee, VAT, and withholding.',
    group: 'utilities',
    icon: 'calculator',
    route: null,
    keywords: 'billing run recovery variance admin fee vat wht reconciliation',
  },

  {
    key: 'soa-issued',
    title: 'Statements of Account',
    summary: 'Every SOA generated, its total, and whether the SMS was sent.',
    group: 'documents',
    icon: 'file-excel',
    route: null,
    keywords: 'soa statement of account sent sms audit trail issued',
  },

  {
    key: 'parking-revenue',
    title: 'Parking Revenue',
    summary: 'Cash collected on paid exits, by day, terminal, attendant, or vehicle, with pass payments and refunds beside it.',
    group: 'parking',
    icon: 'chart-line',
    route: 'parking-revenue',
    permissions: ['reports:view_parking'],
    keywords:
      'gate cash takings collected exits transient hourly terminal attendant shift slot spot bay stall income',
  },
  {
    key: 'parking-shift-cash-variance',
    title: 'Shift Cash Variance',
    summary: 'Expected cash vs what the attendant declared, and who signed it off.',
    group: 'parking',
    icon: 'wallet',
    route: 'shift-cash-variance',
    permissions: ['reports:view_parking'],
    keywords:
      'parking gate till shift cash declared expected variance short over reconciliation handover guard attendant confirm sign off',
  },
  {
    key: 'parking-void-audit',
    title: 'Parking Void Audit',
    summary: 'Voided stays, with reason and who voided them.',
    group: 'parking',
    icon: 'ban',
    route: 'void-audit',
    permissions: ['reports:view_parking'],
    keywords: 'void voided cancelled struck off correction audit reason actor open stay session trail',
  },
  {
    key: 'parking-active-passes',
    title: 'Active Passes',
    summary: 'Monthly passes still covering, about to expire, or lapsed, with holder, plate, and linked tenant.',
    group: 'parking',
    icon: 'ticket',
    route: 'active-passes',
    permissions: ['reports:view_parking'],
    keywords:
      'monthly parking pass parker active expiring lapsed renewal plate holder vehicle tenant lease ownership paid through customers',
  },
  {
    key: 'parking-pass-payments',
    title: 'Parking Pass Payments',
    summary: 'Pass payments and refunds by period, property, method, and who took them.',
    group: 'parking',
    icon: 'receipt',
    route: 'pass-payments',
    permissions: ['reports:view_parking'],
    keywords:
      'monthly parking pass payment refund collected cash gcash bank method taker attendant office bill period history by tenant',
  },
  {
    key: 'parking-unpaid-pass-bills',
    title: 'Unpaid Pass Bills',
    summary: 'Open parking pass bills with holder, due date, and whether the pass still covers the car.',
    group: 'parking',
    icon: 'exclamation-circle',
    route: 'unpaid-pass-bills',
    permissions: ['reports:view_parking'],
    keywords: 'parking pass bill unpaid overdue arrears delinquency auto-renew monthly lease tenant due review',
  },
];

export function isAvailable(entry: ReportEntry): boolean {
  return entry.route !== null;
}

/**
 * Whether the catalog shows `entry` to a session holding `can`: a report
 * still to come to everyone, an available one only to whoever may open it.
 */
export function isListedFor(entry: ReportEntry, can: (code: ReportPermission) => boolean): boolean {
  return !isAvailable(entry) || (entry.permissions ?? []).some(can);
}

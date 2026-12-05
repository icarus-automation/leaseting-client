
export type ParkingSessionStatus = 'OPEN' | 'PAID' | 'VOID';
export type ParkingShiftStatus = 'OPEN' | 'DECLARED' | 'CONFIRMED';

export type ParkingOverviewView = 'IN_PARK' | 'ACTIVITY';

/** How an exit was paid: cash into the drawer, or through one of the org's payment destinations. */
export type ParkingPaymentMethod = 'CASH' | 'ONLINE';

export interface ParkingOverviewSession {
  id: string;
  ticketCode: string;
  plateNumber: string;
  status: ParkingSessionStatus;
  entryAt: string;
  exitAt: string | null;
  terminalId: string;
  terminalName: string;
  propertyId: string;
  propertyName: string;
  vehicleTypeId: string;
  vehicleTypeName: string;
  ratePlanName: string | null;
  billedMinutes: number | null;
  feeAmount: string | null;
  amountTendered: string | null;
  changeGiven: string | null;
  entryAttendantId: string;
  entryAttendantName: string;
  exitAttendantId: string | null;
  exitAttendantName: string | null;
  voidedAt: string | null;
  voidedReason: string | null;
  voidedById: string | null;
  voidedByName: string | null;
  /** Set on a monthly pass stay. An older API leaves it out. */
  passId?: string | null;
  /** The attendant charged a plan that cost more than the best rate. */
  ratePlanOverridden: boolean;
  paymentMethod: ParkingPaymentMethod;
  paymentDestinationName: string | null;
  paymentReferenceLast4: string | null;
  paymentReference: string | null;
}

/** Non-cash exits on one shift through one payment destination. Never part of expected cash. */
export interface ParkingShiftNonCashLine {
  destinationId: string;
  destinationName: string;
  exits: number;
  amount: string;
}

export interface ParkingOverviewShift {
  id: string;
  status: ParkingShiftStatus;
  openedAt: string;
  declaredAt: string | null;
  confirmedAt: string | null;
  /** The cash the drawer should hold: cash exits and cash pass payments only. */
  expectedCash: string;
  declaredCash: string | null;
  /** Declared less expected. */
  variance: string | null;
  note: string | null;
  /** What the supervisor counted when verifying. Null until verified, and on shifts confirmed before counting was recorded. */
  receivedCash: string | null;
  /** Received less declared. */
  receivedVariance: string | null;
  verifyNote: string | null;
  nonCashTotal: string;
  nonCash: ParkingShiftNonCashLine[];
  terminalId: string;
  terminalName: string;
  propertyId: string;
  propertyName: string;
  attendantId: string;
  attendantName: string;
  confirmedById: string | null;
  confirmedByName: string | null;
}

export interface ParkingOverviewSummary {
  inParkCount: number;
  openShiftCount: number;
  shiftsPendingConfirm: number;
  paidExitsToday: number;
  voidsToday: number;
  collectedToday: string;
}

export interface ParkingOverviewScope {
  propertyId?: string;
  terminalId?: string;
}

export interface ParkingOverviewSessionQuery extends ParkingOverviewScope {
  view?: ParkingOverviewView;
  plate?: string;
  limit?: number;
}

export interface ParkingOverviewShiftQuery extends ParkingOverviewScope {
  status?: ParkingShiftStatus;
  limit?: number;
}

export interface VerifyParkingShiftRequest {
  receivedCash: number;
  note?: string;
}

export type ParkingRevenueGranularity = 'daily' | 'weekly' | 'monthly';

export interface ParkingRevenueTrendPoint {
  bucket: string;
  startsOn: string;
  endsOn: string;
  sessionRevenue: string;
  passRevenue: string;
  revenue: string;
}

export interface ParkingRevenueTrends {
  granularity: ParkingRevenueGranularity;
  from: string;
  to: string;
  points: ParkingRevenueTrendPoint[];
  total: string;
}

export interface ParkingRevenueTrendsQuery extends ParkingOverviewScope {
  granularity?: ParkingRevenueGranularity;
  from?: string;
  to?: string;
}

/** Stays that arrived and left in one Manila clock hour. */
export interface ParkingPeakHour {
  /** 0 is midnight to 1 AM. */
  hour: number;
  arrivals: number;
  exits: number;
}

/**
 * Arrivals by entry hour and exits by exit hour over a date range. Voided stays are
 * left out and a stay still parked only arrives. `hours` always has all 24.
 */
export interface ParkingPeakHours {
  from: string;
  to: string;
  arrivals: number;
  exits: number;
  hours: ParkingPeakHour[];
}


export type ParkingSessionStatus = 'OPEN' | 'PAID' | 'VOID';
export type ParkingShiftStatus = 'OPEN' | 'DECLARED' | 'CONFIRMED';

export type ParkingOverviewView = 'IN_PARK' | 'ACTIVITY';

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
}

export interface ParkingOverviewShift {
  id: string;
  status: ParkingShiftStatus;
  openedAt: string;
  declaredAt: string | null;
  confirmedAt: string | null;
  expectedCash: string;
  declaredCash: string | null;
  variance: string | null;
  note: string | null;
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

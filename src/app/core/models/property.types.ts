import type { ChargeLine } from './charge-item.types';
import type { BillType, PricingBasis, PropertyMode, UnitStatus } from './enums';
import type { LateFeeAmount } from './late-fee-rule.types';
import type { LeaseRentSnapshot } from './lease.types';

export interface UnitSummary {
  total: number;
  settled: number;
  overdue: number;
  vacant: number;
}

export interface PropertyTypeRef {
  id: string;
  name: string;
}

/** Who this property's tenants contact, shown in Residence Care. Missing from an older API. */
export interface PropertyContactFields {
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  officeHours?: string | null;
}

export interface PropertyResponse extends PropertyContactFields {
  id: string;
  name: string;
  type: PropertyTypeRef;
  addressLine: string;
  city: string;
  mode: PropertyMode;
  imageUrl: string | null;
  defaultRatePerSqm: number | null;
  duesPricingBasis: PricingBasis;
  duesAmount: number | null;
  duesRatePerSqm: number | null;
  duesDueDay: number;
  /** Whether a new lease here starts with Leaseting billing its electricity. */
  billsElectricityByDefault: boolean;
  /** Whether a new lease here starts with Leaseting billing its water. */
  billsWaterByDefault: boolean;
  /**
   * The late-fee policy leases here start from instead of Settings › Late fees, or null.
   * Missing from an older API.
   */
  lateFeePolicy?: { graceDays: number; fee: LateFeeAmount } | null;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyListItem extends PropertyResponse {
  unitSummary: UnitSummary;
}

export interface PropertyFloorItem {
  id: string;
  level: number;
  name: string | null;
  planImageUrl: string | null;
  planThumbUrl: string | null;
}

export interface PropertyDetail extends PropertyResponse {
  floors: PropertyFloorItem[];
}

export interface CreatePropertyPayload extends PropertyContactFields {
  name: string;
  propertyTypeId: string;
  addressLine: string;
  city: string;
  mode: PropertyMode;
  defaultRatePerSqm?: number | null;
  duesPricingBasis?: PricingBasis;
  duesAmount?: number | null;
  duesRatePerSqm?: number | null;
  duesDueDay?: number;
  billsElectricityByDefault?: boolean;
  billsWaterByDefault?: boolean;
  lateFeeOverride?: boolean;
  lateFeeGraceDays?: number;
  lateFeeKind?: 'FIXED' | 'PERCENT';
  lateFeeAmount?: number;
  lateFeePercent?: number;
}

export type UpdatePropertyPayload = Partial<Omit<CreatePropertyPayload, 'mode'>>;

/** A property's own late-fee policy: set it, or remove it with lateFeeOverride false. */
export type PropertyLateFeePayload =
  | { lateFeeOverride: false }
  | { lateFeeOverride: true; lateFeeGraceDays: number; lateFeeKind: 'FIXED'; lateFeeAmount: number }
  | { lateFeeOverride: true; lateFeeGraceDays: number; lateFeeKind: 'PERCENT'; lateFeePercent: number };

export interface FloorResponse {
  id: string;
  level: number;
  name: string | null;
  planImageUrl: string | null;
  planThumbUrl: string | null;
  propertyId: string;
  createdAt: string;
  updatedAt: string;
}

export interface MapCoordinates {
  points: [number, number][];
}

export interface FloorUnitItem {
  id: string;
  unitNo: string;
  monthlyRent: string | null;
  mapCoordinates: MapCoordinates | null;
  notes: string | null;
  status: UnitStatus;
  hasOverdueBills: boolean;
  activeLease: { id: string; residentName: string } | null;
  currentOwner: { id: string; residentName: string } | null;
}

export interface FloorDetail extends FloorResponse {
  units: FloorUnitItem[];
  summary: UnitSummary;
}

export interface CreateFloorPayload {
  level: number;
  name?: string;
}

export interface UnitQuote {
  pricingBasis: PricingBasis;
  monthlyRent: string | null;
  computedMonthlyRent: number | null;
}

export interface UnitPricingRead extends UnitQuote {
  floorAreaSqm: number | null;
  ratePerSqmOverride: number | null;
  effectiveRatePerSqm: number | null;
}

export interface UnitResponse extends UnitPricingRead {
  id: string;
  unitNo: string;
  mapCoordinates: MapCoordinates | null;
  notes: string | null;
  floorId: string;
  propertyId: string;
  createdAt: string;
  updatedAt: string;
}

export interface UnitOutstandingBill {
  id: string;
  type: BillType;
  /** Names the charge, such as Key Deposit or Late fee. Missing from an older API. */
  chargeName?: string | null;
  amount: string;
  dueDate: string;
}

export interface UnitActiveLease extends LeaseRentSnapshot {
  id: string;
  startDate: string;
  endDate: string;
  monthlyRent: string;
  rentCharges: ChargeLine[] | null;
  dueDay: number;
  resident: {
    id: string;
    firstName: string;
    lastName: string;
    email: string | null;
    contactNo: string;
  };
  outstandingBills: UnitOutstandingBill[];
}

export interface UnitCurrentOwnership {
  id: string;
  startDate: string;
  endDate: string | null;
  price: string | null;
  note: string | null;
  billsElectricity: boolean;
  billsWater: boolean;
  resident: {
    id: string;
    firstName: string;
    lastName: string;
    email: string | null;
    contactNo: string;
  };
  outstandingBills: UnitOutstandingBill[];
}

export interface UnitDetail extends UnitResponse {
  mode: PropertyMode;
  status: UnitStatus;
  hasOverdueBills: boolean;
  activeLease: UnitActiveLease | null;
  currentOwnership: UnitCurrentOwnership | null;
}

export type UnitFieldsWrite = {
  unitNo: string;
  notes?: string;
} & (
  | {
      pricingBasis: 'FIXED';
      monthlyRent?: number;
    }
  | {
      pricingBasis: 'PER_SQM';
      floorAreaSqm: number;
      ratePerSqmOverride: number | null;
    }
);

export interface UnitMapWrite {
  mapCoordinates: MapCoordinates | null;
}

export type CreateUnitPayload = UnitFieldsWrite;
export type UpdateUnitPayload = UnitFieldsWrite | UnitMapWrite;

interface UnitPickerBase {
  id: string;
  unitNo: string;
  status: UnitStatus;
  floor: { id: string; level: number };
  property: { id: string; name: string };
}

export type UnitPickerItem =
  | (UnitPickerBase & UnitQuote)
  | (UnitPickerBase & {
      pricingBasis: null;
      monthlyRent: null;
      computedMonthlyRent: null;
    });

export type GridId =
  | 'residents'
  | 'bills'
  | 'leases'
  | 'soa'
  | 'audit-events'
  | 'maintenance-requests'
  | 'payment-submissions';

export type FilterValue = string | number | boolean;
export type GridFilters = Record<string, FilterValue>;

export interface FilterChip {
  key: string;
  label: string;
  value: string;
}

export type QuerySource = 'keywords' | 'model' | 'none';

export interface GridQueryResult {
  grid: GridId;
  filters: GridFilters;
  chips: FilterChip[];
  unresolved: string[];
  source: QuerySource;
}

export interface GridQueryPayload {
  grid: GridId;
  text: string;
}

export function chipKeys(chip: FilterChip): string[] {
  return chip.key.split(',');
}

/**
 * Whether every filter a chip stands for is still the one it was made for.
 * False once a tab or a filter field changed it, so the chip no longer tells the truth.
 */
export function chipHolds(chip: FilterChip, made: GridFilters, applied: GridFilters): boolean {
  return chipKeys(chip).every((key) => made[key] === applied[key]);
}

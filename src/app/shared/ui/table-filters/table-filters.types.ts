import type { FilterValue } from '../../../core/models/grid-query.types';

export interface FilterOption {
  label: string;
  value: FilterValue;
}

interface FieldBase {
  /** The list parameter it sets. */
  key: string;
  label: string;
}

export interface SelectFilterField extends FieldBase {
  kind: 'select';
  options: FilterOption[];
  placeholder: string;
}

export interface TextFilterField extends FieldBase {
  kind: 'text';
  placeholder: string;
}

/** A day, sent as yyyy-MM-dd. The paired key keeps a range from running backwards. */
export interface DateFilterField extends FieldBase {
  kind: 'date';
  notAfter?: string;
  notBefore?: string;
}

export interface AmountFilterField extends FieldBase {
  kind: 'amount';
}

export type FilterField = SelectFilterField | TextFilterField | DateFilterField | AmountFilterField;

/** The from and to fields of a date range. */
export function dateRangeFields(label: string, from: string, to: string): DateFilterField[] {
  return [
    { kind: 'date', key: from, label: `${label} from`, notAfter: to },
    { kind: 'date', key: to, label: `${label} to`, notBefore: from },
  ];
}

/** The lowest and highest fields of an amount range. */
export function amountRangeFields(label: string, min: string, max: string): AmountFilterField[] {
  return [
    { kind: 'amount', key: min, label: `${label} from` },
    { kind: 'amount', key: max, label: `${label} up to` },
  ];
}

/** A property picker, or no field at all when there is nothing to pick between. */
export function propertyField(options: FilterOption[]): SelectFilterField[] {
  return options.length > 1
    ? [{ kind: 'select', key: 'propertyId', label: 'Property', options, placeholder: 'Any property' }]
    : [];
}

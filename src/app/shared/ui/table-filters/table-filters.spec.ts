import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { GridQueryService } from '../../../core/kit/grid-query.service';
import type { GridQueryResult } from '../../../core/models/grid-query.types';
import { TableFilterState } from '../../utils/table-filter-state';
import { TableFilters } from './table-filters';
import { type FilterField, amountRangeFields } from './table-filters.types';

const LATE_FEES: GridQueryResult = {
  grid: 'bills',
  filters: { charge: 'Late fee', status: 'UNPAID' },
  chips: [
    { key: 'charge', label: 'Charge', value: 'Late fee' },
    { key: 'status', label: 'Status', value: 'Unpaid' },
  ],
  unresolved: [],
  source: 'keywords',
};

@Component({
  imports: [TableFilters],
  template: `
    <app-table-filters
      grid="bills"
      placeholder="Try"
      searchLabel="Search bills"
      [state]="state"
      [fields]="fields"
      (changed)="loads.push(state.values())"
    />
  `,
})
class Host {
  readonly state = new TableFilterState({ viewKeys: ['status'] });
  readonly fields: FilterField[] = [
    { kind: 'text', key: 'charge', label: 'Charge', placeholder: 'Such as Late fee' },
    ...amountRangeFields('Amount', 'amountMin', 'amountMax'),
  ];
  readonly loads: unknown[] = [];
}

describe('TableFilters', () => {
  const query = { parse: vi.fn() };
  let allowed: boolean;
  let fixture: ComponentFixture<Host>;

  beforeEach(() => {
    vi.useFakeTimers();
    allowed = true;
    query.parse.mockReturnValue(of(LATE_FEES));
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        { provide: AuthService, useValue: { can: () => allowed } },
        { provide: GridQueryService, useValue: query },
      ],
    });
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  function render(): void {
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  }

  const host = () => fixture.nativeElement as HTMLElement;
  const text = () => (host().textContent ?? '').replace(/\s+/g, ' ');
  const button = (label: string) =>
    [...host().querySelectorAll('button')].find((element) => element.textContent?.trim().startsWith(label));
  const box = () => host().querySelector('#filter-bills-q') as HTMLInputElement;
  const describeBox = () => host().querySelector('input[name="query"]') as HTMLInputElement;

  function type(field: HTMLInputElement, value: string): void {
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function describeList(value: string): void {
    type(describeBox(), value);
    host().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('applies typed search once the typing rests, and keeps the space between words', () => {
    render();
    type(box(), 'late');
    type(box(), 'late ');
    expect(fixture.componentInstance.loads).toEqual([]);

    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(fixture.componentInstance.loads).toEqual([{ q: 'late ' }]);
    expect(box().value).toBe('late ');
  });

  it('shows a described search as chips and as field values, in place of what was there', () => {
    render();
    type(box(), 'santos');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    describeList('unpaid late fees');

    expect(query.parse).toHaveBeenCalledWith('bills', 'unpaid late fees');
    expect(fixture.componentInstance.state.values()).toEqual(LATE_FEES.filters);
    expect(box().value).toBe('');
    expect(text()).toContain('ChargeLate fee');

    button('Filters')!.click();
    fixture.detectChanges();
    expect((host().querySelector('#filter-bills-charge') as HTMLInputElement).value).toBe('Late fee');
  });

  it('drops a chip once its filter was changed elsewhere, or removed', () => {
    render();
    describeList('unpaid late fees');

    fixture.componentInstance.state.patch({ status: 'PAID' });
    fixture.detectChanges();
    expect(text()).not.toContain('StatusUnpaid');

    (host().querySelector('[aria-label="Remove filter Charge: Late fee"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.state.values()).toEqual({ status: 'PAID' });
    expect(text()).not.toContain('ChargeLate fee');
  });

  it('removes both chips that share a key', () => {
    query.parse.mockReturnValue(
      of({
        ...LATE_FEES,
        filters: { q: 'santos SOA-1' },
        chips: [
          { key: 'q', label: 'Tenant', value: 'santos' },
          { key: 'q', label: 'SOA no.', value: 'SOA-1' },
        ],
      }),
    );
    render();
    describeList('santos SOA-1');

    (host().querySelector('[aria-label="Remove filter Tenant: santos"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.state.values()).toEqual({});
    expect(text()).not.toContain('SOA no.');
  });

  it('leaves the list alone when nothing was understood, and says what was not', () => {
    query.parse.mockReturnValue(of({ ...LATE_FEES, filters: {}, chips: [], unresolved: ['No property called Foo'], source: 'none' }));
    render();
    fixture.componentInstance.state.patch({ q: 'santos' });
    describeList('in Foo');

    expect(fixture.componentInstance.state.values()).toEqual({ q: 'santos' });
    expect(text()).toContain('Not applied. No property called Foo.');
  });

  it('keeps a negative amount in its field with an error, and never applies it', () => {
    render();
    button('Filters')!.click();
    fixture.detectChanges();
    const amount = host().querySelector('#filter-bills-amountMin') as HTMLInputElement;
    amount.dispatchEvent(new FocusEvent('focus'));

    amount.value = '-100';
    amount.dispatchEvent(new InputEvent('input', { inputType: 'insertText' }));
    fixture.detectChanges();
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(fixture.componentInstance.loads).toEqual([]);
    expect(fixture.componentInstance.state.values()).toEqual({});
    expect(amount.value).toBe('-100');
    expect(text()).toContain("Amount can't be negative");

    amount.value = '100';
    amount.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward' }));
    fixture.detectChanges();
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(fixture.componentInstance.loads).toEqual([{ amountMin: 100 }]);
  });

  it('clears the fields, the description and anything half typed at once, and the tab the search picked', () => {
    render();
    describeList('unpaid late fees');
    type(box(), 'half typ');

    button('Clear filters')!.click();
    fixture.detectChanges();
    vi.advanceTimersByTime(1_000);
    fixture.detectChanges();

    expect(fixture.componentInstance.state.values()).toEqual({});
    expect(describeBox().value).toBe('');
    expect(box().value).toBe('');
    expect(fixture.componentInstance.loads.at(-1)).toEqual({});
    expect(button('Clear filters')).toBeUndefined();
  });

  it('keeps plain search and hides the described one without kit:use', () => {
    allowed = false;
    render();
    expect(describeBox()).toBeNull();
    expect(box()).not.toBeNull();
  });
});

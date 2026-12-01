import { entityChips, readEntities } from './kit-entity.util';

const chips = (value: unknown) => entityChips(readEntities(value));

describe('Kit entity chips', () => {
  it('opens each type on its page', () => {
    const links = chips([
      { type: 'bill', id: 'b-1', label: 'Rent' },
      { type: 'tenant', id: 't-1', label: 'Mark Bello' },
      { type: 'lease', id: 'l-1', label: 'Lease' },
      { type: 'property', id: 'p-1', label: 'Brickstone' },
      { type: 'unit', id: 'u-1', label: 'Unit 105', propertyId: 'p-2' },
    ]).map((chip) => chip.link);
    expect(links).toEqual([
      ['/bills', 'b-1'],
      ['/residents', 't-1'],
      ['/leases', 'l-1'],
      ['/properties', 'p-1'],
      ['/properties', 'p-2'],
    ]);
  });

  it('shows the sublabel and status, and reads them out', () => {
    const [chip] = chips([
      { type: 'bill', id: 'b-1', label: 'Late fee · due 1 Dec 2026', sublabel: '₱500', status: 'OVERDUE' },
    ]);
    expect(chip.sublabel).toBe('₱500');
    expect(chip.status).toEqual({ label: 'Overdue', tone: 'destructive' });
    expect(chip.description).toBe('Open bill: Late fee · due 1 Dec 2026, ₱500, Overdue');
  });

  it('leaves the status out when there is none, or a newer one this client does not know', () => {
    expect(chips([{ type: 'tenant', id: 't-1', label: 'Mark Bello' }])[0].status).toBeNull();
    expect(chips([{ type: 'bill', id: 'b-1', label: 'Rent', status: 'DISPUTED' }])[0].status).toBeNull();
  });

  it('reads anything that is not a list of records as no chips', () => {
    for (const value of [undefined, null, 'tenant', {}, []]) expect(chips(value)).toEqual([]);
  });

  it('skips what has nowhere to go: reserved types, a unit with no property, ids that are paths', () => {
    expect(
      chips([
        { type: 'work_order', id: 'w-1', label: 'Leak' },
        { type: 'unit', id: 'u-1', label: 'Unit 105' },
        { type: 'bill', id: '../settings', label: 'Rent' },
        { type: 'constructor', id: 'x', label: 'Nope' },
        { type: 'bill', id: 'b-1' },
        null,
      ]),
    ).toEqual([]);
  });
});

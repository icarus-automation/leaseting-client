import { historyGroups } from './kit-history.util';

const NOW = new Date(2026, 11, 1, 15, 0);
const at = (title: string, date: Date) => ({ id: title, title, updatedAt: date.toISOString() });
const ITEMS = [
  at('Unpaid tenants', new Date(2026, 11, 1, 1, 13)),
  at('Leases ending', new Date(2026, 10, 30, 23, 59)),
  at('Resident list', new Date(2026, 10, 3, 9, 0)),
  at('Old notice', new Date(2025, 10, 3, 9, 0)),
];

describe('historyGroups', () => {
  it('groups by calendar age, with a date only as long as it needs', () => {
    const groups = historyGroups(ITEMS, '', NOW).map(({ label, items }) => [label, items.map(({ when }) => when)]);
    expect(groups).toEqual([
      ['Today', ['1:13 AM']],
      ['Past week', ['Mon']],
      ['Older', ['Nov 3', 'Nov 3, 2025']],
    ]);
  });

  it('keeps only matching titles, and no empty groups', () => {
    const groups = historyGroups(ITEMS, ' LEASES ', NOW);
    expect(groups).toHaveLength(1);
    expect(groups[0].items.map(({ conversation }) => conversation.title)).toEqual(['Leases ending']);
    expect(historyGroups(ITEMS, 'parking', NOW)).toEqual([]);
  });
});

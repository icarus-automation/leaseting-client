import { TableFilterState } from './table-filter-state';

describe('TableFilterState', () => {
  it('adds filters and drops the ones set blank', () => {
    const filters = new TableFilterState();
    filters.patch({ q: 'late fee', amountMin: 0, type: 'RENT' });
    filters.patch({ q: '  ', type: null });
    expect(filters.values()).toEqual({ amountMin: 0 });
  });

  it('does not count a tab as a filter, and stays on it when cleared', () => {
    const filters = new TableFilterState({ initial: { status: 'OPEN' }, viewKeys: ['status'] });
    expect(filters.isFiltered()).toBe(false);
    filters.patch({ status: 'RESOLVED', q: 'leak' });
    expect(filters.isFiltered()).toBe(true);
    filters.clear();
    expect(filters.values()).toEqual({ status: 'RESOLVED' });
  });

  it('goes back to the tab a search moved away from, unless another was picked since', () => {
    const filters = new TableFilterState({ initial: { status: 'OPEN' }, viewKeys: ['status'] });
    filters.search({ status: 'RESOLVED', q: 'leak' });
    filters.search({ q: 'sink' });
    filters.clear();
    expect(filters.values()).toEqual({ status: 'OPEN' });

    filters.search({ q: 'sink' });
    filters.patch({ status: 'IN_PROGRESS' });
    filters.clear();
    expect(filters.values()).toEqual({ status: 'IN_PROGRESS' });
  });

  it('starts over on a described search, apart from the keys it keeps', () => {
    const filters = new TableFilterState({
      initial: { scope: 'archived' },
      viewKeys: ['scope'],
      keepOnSearch: ['scope'],
    });
    filters.patch({ propertyId: 'p-1' });
    filters.search({ q: 'santos' });
    expect(filters.values()).toEqual({ scope: 'archived', q: 'santos' });
    filters.search({ scope: 'active' });
    expect(filters.values()).toEqual({ scope: 'active' });
  });
});

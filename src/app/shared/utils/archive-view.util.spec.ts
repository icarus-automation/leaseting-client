import { ARCHIVE_VIEWS, inArchiveView } from './archive-view.util';

describe('archive views', () => {
  const rows = [
    { name: 'Car', isArchived: false },
    { name: 'Truck', isArchived: true },
    { name: 'Van', isArchived: false },
  ];

  it('splits rows into current and archived, keeping their order', () => {
    expect(inArchiveView(rows, 'current').map((row) => row.name)).toEqual(['Car', 'Van']);
    expect(inArchiveView(rows, 'archived').map((row) => row.name)).toEqual(['Truck']);
  });

  it('labels the views the way Tenants does', () => {
    expect(ARCHIVE_VIEWS.map((view) => view.label)).toEqual(['Current', 'Archived']);
  });
});

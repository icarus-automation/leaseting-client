import type { SegmentedOption } from '../ui/segmented-control/segmented-control';

/** The two lists a catalog with archiving shows: what is in use, and what can be restored. */
export type ArchiveView = 'current' | 'archived';

/** The labels Tenants uses for the same choice. */
export const ARCHIVE_VIEWS: readonly SegmentedOption<ArchiveView>[] = [
  { value: 'current', label: 'Current' },
  { value: 'archived', label: 'Archived' },
];

/** The rows that belong in one view, in their given order. */
export function inArchiveView<T extends { isArchived: boolean }>(rows: readonly T[], view: ArchiveView): T[] {
  return rows.filter((row) => row.isArchived === (view === 'archived'));
}

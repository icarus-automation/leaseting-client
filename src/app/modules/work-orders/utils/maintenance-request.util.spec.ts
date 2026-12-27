import type { ApiMaintenanceRequest, StaffMaintenanceRequest } from '../../../core/models/maintenance-request.types';
import {
  activityRows,
  afterHeading,
  canCancelRequest,
  canReopenRequest,
  isReopened,
  nextRequestAction,
  photoCountLabel,
  requestEmptyState,
  requestStatusBadge,
  requestResidentName,
  requestUnitLabel,
  threadRows,
  viewStatus,
  withLifecycleDefaults,
} from './maintenance-request.util';

describe('requestStatusBadge', () => {
  it('gives Open the warning tone, since it is the one waiting on someone', () => {
    expect(requestStatusBadge('OPEN')).toEqual({ label: 'Open', tone: 'warning' });
  });

  it('labels In progress and Resolved', () => {
    expect(requestStatusBadge('IN_PROGRESS')).toEqual({ label: 'In progress', tone: 'neutral' });
    expect(requestStatusBadge('RESOLVED')).toEqual({ label: 'Resolved', tone: 'success' });
  });

  it('gives Cancelled the quiet tone, since nothing waits on it', () => {
    expect(requestStatusBadge('CANCELLED')).toEqual({ label: 'Cancelled', tone: 'neutral' });
  });
});

describe('nextRequestAction', () => {
  it('only moves forward: Start from Open, Resolve from In progress', () => {
    expect(nextRequestAction('OPEN')).toBe('start');
    expect(nextRequestAction('IN_PROGRESS')).toBe('resolve');
  });

  it('offers nothing once a request is resolved or cancelled', () => {
    expect(nextRequestAction('RESOLVED')).toBeNull();
    expect(nextRequestAction('CANCELLED')).toBeNull();
  });
});

describe('cancel and reopen', () => {
  it('cancels work that is not finished, and reopens only what was resolved', () => {
    expect((['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED'] as const).filter(canCancelRequest)).toEqual([
      'OPEN',
      'IN_PROGRESS',
    ]);
    expect((['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED'] as const).filter(canReopenRequest)).toEqual(['RESOLVED']);
  });

  it('reads as reopened until it is resolved again', () => {
    const reopenedAt = '2026-09-16T01:00:00.000Z';
    expect(isReopened({ status: 'OPEN', reopenedAt: null })).toBe(false);
    expect(isReopened({ status: 'OPEN', reopenedAt })).toBe(true);
    expect(isReopened({ status: 'IN_PROGRESS', reopenedAt })).toBe(true);
    expect(isReopened({ status: 'RESOLVED', reopenedAt })).toBe(false);
    expect(afterHeading({ status: 'OPEN', reopenedAt })).toBe('After the last repair');
    expect(afterHeading({ status: 'RESOLVED', reopenedAt })).toBe('After');
  });
});

const OLD_REQUEST: ApiMaintenanceRequest = {
  id: 'req-1',
  title: 'Kitchen sink clogged',
  notes: 'Drains slowly.',
  status: 'RESOLVED',
  photoUrls: [],
  resolveNote: 'Cleared the trap.',
  startedAt: '2026-09-15T02:00:00.000Z',
  resolvedAt: '2026-09-15T03:00:00.000Z',
  createdAt: '2026-09-15T01:00:00.000Z',
  updatedAt: '2026-09-15T03:00:00.000Z',
  leaseId: 'lease-1',
  resident: { id: 't-1', firstName: 'Ace Gabriel', lastName: 'Pasiliao' },
  unit: { id: 'u-1', unitNo: '106', property: { id: 'p-1', name: 'Brickstone Boarding House' } },
  startedBy: { id: 's-1', name: 'Leaseting Admin' },
  resolvedBy: null,
};

describe('withLifecycleDefaults', () => {
  it('fills what an older request leaves out, with its activity from the dates it has', () => {
    const request = withLifecycleDefaults(OLD_REQUEST);

    expect(request.resolutionPhotoUrls).toEqual([]);
    expect(request.cancelReason).toBeNull();
    expect(request.reopenNote).toBeNull();
    expect(activityRows(request).map((row) => [row.label, row.note])).toEqual([
      ['Started by Leaseting Admin', null],
      ['Resolved by staff', 'Cleared the trap.'],
    ]);
  });

  it('shows no activity for an older request nobody started', () => {
    const request = withLifecycleDefaults({ ...OLD_REQUEST, status: 'OPEN', startedAt: null, resolvedAt: null });
    expect(activityRows(request)).toEqual([]);
  });

  it('keeps what the API does send', () => {
    const timeline: StaffMaintenanceRequest['timeline'] = [];
    const request = withLifecycleDefaults({ ...OLD_REQUEST, resolutionPhotoUrls: ['/after.jpg'], timeline });
    expect(request.resolutionPhotoUrls).toEqual(['/after.jpg']);
    expect(request.timeline).toBe(timeline);
  });
});

describe('activityRows', () => {
  it('names the tenant or the staff member, and shows only proof that After does not', () => {
    const entry = { by: null, byResident: false, note: null, photoUrls: [] };
    const request = withLifecycleDefaults({
      ...OLD_REQUEST,
      resolutionPhotoUrls: ['/new.jpg'],
      timeline: [
        { ...entry, type: 'CREATED', at: '1', byResident: true },
        { ...entry, type: 'STARTED', at: '2', by: { id: 's-1', name: 'Ops' } },
        { ...entry, type: 'RESOLVED', at: '3', by: { id: 's-1', name: 'Ops' }, note: 'Done', photoUrls: ['/old.jpg'] },
        { ...entry, type: 'REOPENED', at: '4', byResident: true, note: 'Again', photoUrls: ['/again.jpg'] },
        { ...entry, type: 'RESOLVED', at: '5', photoUrls: ['/new.jpg'] },
        { ...entry, type: 'CANCELLED', at: '6', note: 'Duplicate' },
      ],
    });

    expect(activityRows(request).map((row) => [row.label, row.noteLabel, row.note, row.photoUrls])).toEqual([
      ['Started by Ops', '', null, []],
      ['Resolved by Ops', 'Note to tenant', 'Done', ['/old.jpg']],
      ['Reopened by Ace Gabriel Pasiliao', 'Still not fixed', 'Again', ['/again.jpg']],
      ['Resolved by staff', 'Note to tenant', null, []],
      ['Cancelled by staff', 'Reason', 'Duplicate', []],
    ]);
  });
});

describe('threadRows', () => {
  it('puts replies and internal notes between the steps, by when they happened', () => {
    const entry = { by: null, byResident: false, note: null, photoUrls: [] };
    const comment = { byResident: false, isInternal: false, by: { id: 's-1', name: 'Ops' } };
    const request = withLifecycleDefaults({
      ...OLD_REQUEST,
      timeline: [
        { ...entry, type: 'CREATED', at: '2026-09-15T01:00:00.000Z', byResident: true },
        { ...entry, type: 'STARTED', at: '2026-09-15T03:00:00.000Z' },
        { ...entry, type: 'RESOLVED', at: '2026-09-15T05:00:00.000Z' },
      ],
      comments: [
        { ...comment, id: 'c-1', body: 'Is anyone coming?', createdAt: '2026-09-15T02:00:00.000Z', byResident: true, by: null },
        { ...comment, id: 'c-2', body: 'Needs a new valve.', createdAt: '2026-09-15T04:00:00.000Z', isInternal: true },
        { ...comment, id: 'c-3', body: 'All done.', createdAt: '2026-09-15T06:00:00.000Z', by: null },
      ],
    });

    const read = threadRows(request).map((row) =>
      row.kind === 'step' ? row.step.label : [row.comment.author, row.comment.body, row.comment.isInternal],
    );
    expect(read).toEqual([
      ['Ace Gabriel Pasiliao', 'Is anyone coming?', false],
      'Started by staff',
      ['Ops', 'Needs a new valve.', true],
      'Resolved by staff',
      ['Staff', 'All done.', false],
    ]);
  });

  it('is only the steps on an API without comments', () => {
    const request = withLifecycleDefaults(OLD_REQUEST);

    expect(request.comments).toBeNull();
    expect(request.latestReply).toBeNull();
    expect(threadRows(request).every((row) => row.kind === 'step')).toBe(true);
  });
});

describe('viewStatus', () => {
  it('sends the tab status, and no status for All', () => {
    expect(viewStatus('OPEN')).toBe('OPEN');
    expect(viewStatus('RESOLVED')).toBe('RESOLVED');
    expect(viewStatus('ALL')).toBeUndefined();
  });
});

describe('request labels', () => {
  const request = {
    resident: { id: 't-1', firstName: 'Ace Gabriel', lastName: 'Pasiliao' },
    unit: { id: 'u-1', unitNo: '106', property: { id: 'p-1', name: 'Brickstone Boarding House' } },
  };

  it('names the tenant and the unit with its property', () => {
    expect(requestResidentName(request)).toBe('Ace Gabriel Pasiliao');
    expect(requestUnitLabel(request)).toBe('Unit 106 · Brickstone Boarding House');
  });

  it('counts photos in words', () => {
    expect(photoCountLabel(1)).toBe('1 photo');
    expect(photoCountLabel(3)).toBe('3 photos');
  });
});

describe('requestEmptyState', () => {
  it('explains each tab', () => {
    expect(requestEmptyState('OPEN', false).heading).toBe('No open requests');
    expect(requestEmptyState('IN_PROGRESS', false).heading).toBe('Nothing in progress');
    expect(requestEmptyState('RESOLVED', false).heading).toBe('No resolved requests');
    expect(requestEmptyState('CANCELLED', false).heading).toBe('No cancelled requests');
    expect(requestEmptyState('ALL', false).heading).toBe('No maintenance requests yet');
  });

  it('points a property-filtered tab at the other properties', () => {
    expect(requestEmptyState('OPEN', true).description).toContain('All properties');
  });
});

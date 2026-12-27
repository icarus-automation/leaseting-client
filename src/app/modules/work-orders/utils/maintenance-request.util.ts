import type {
  ApiMaintenanceRequest,
  MaintenanceRequest,
  MaintenanceRequestActor,
  MaintenanceRequestStatus,
  MaintenanceTimelineEntry,
  MaintenanceTimelineType,
  StaffMaintenanceRequest,
} from '../../../core/models/maintenance-request.types';
import type { IconName } from '../../../shared/ui/icon/icon-set';
import type { BadgeTone } from '../../../shared/ui/status-badge/status-badge';

/** The API's limit for a resolve note, a cancel reason and a reopen note. */
export const REQUEST_NOTE_MAX = 500;
/** The API's limit for a reply or an internal note. */
export const REQUEST_COMMENT_MAX = 2000;
export const REQUEST_PHOTO_MAX = 3;

export type RequestView = MaintenanceRequestStatus | 'ALL';

export type RequestAction = 'start' | 'resolve';

export function requestStatusBadge(status: MaintenanceRequestStatus): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'OPEN':
      return { label: 'Open', tone: 'warning' };
    case 'IN_PROGRESS':
      return { label: 'In progress', tone: 'neutral' };
    case 'RESOLVED':
      return { label: 'Resolved', tone: 'success' };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'neutral' };
  }
}

export function nextRequestAction(status: MaintenanceRequestStatus): RequestAction | null {
  switch (status) {
    case 'OPEN':
      return 'start';
    case 'IN_PROGRESS':
      return 'resolve';
    default:
      return null;
  }
}

/** Staff can call off work that is not finished. */
export function canCancelRequest(status: MaintenanceRequestStatus): boolean {
  return status === 'OPEN' || status === 'IN_PROGRESS';
}

export function canReopenRequest(status: MaintenanceRequestStatus): boolean {
  return status === 'RESOLVED';
}

/** Reopened and not resolved since. */
export function isReopened(request: Pick<MaintenanceRequest, 'status' | 'reopenedAt'>): boolean {
  return request.reopenedAt !== null && (request.status === 'OPEN' || request.status === 'IN_PROGRESS');
}

/** The heading over completion proof, which after a reopening is from a repair that did not hold. */
export function afterHeading(request: Pick<MaintenanceRequest, 'status' | 'reopenedAt'>): string {
  return isReopened(request) ? 'After the last repair' : 'After';
}

export interface ActivityRow {
  label: string;
  at: string;
  noteLabel: string;
  note: string | null;
  photoUrls: string[];
}

const ACTIVITY_VERB: Record<MaintenanceTimelineType, string> = {
  CREATED: 'Submitted',
  STARTED: 'Started',
  RESOLVED: 'Resolved',
  REOPENED: 'Reopened',
  CANCELLED: 'Cancelled',
};

const ACTIVITY_NOTE_LABEL: Record<MaintenanceTimelineType, string> = {
  CREATED: '',
  STARTED: '',
  RESOLVED: 'Note to tenant',
  REOPENED: 'Still not fixed',
  CANCELLED: 'Reason',
};

/**
 * What happened after the request came in. Completion photos already shown
 * under After are left out, so only an earlier round's appear here.
 */
export function activityRows(request: StaffMaintenanceRequest): ActivityRow[] {
  const shown = new Set(request.resolutionPhotoUrls);
  return request.timeline
    .filter((entry) => entry.type !== 'CREATED')
    .map((entry) => ({
      label: `${ACTIVITY_VERB[entry.type]} by ${activityActor(entry, request)}`,
      at: entry.at,
      noteLabel: ACTIVITY_NOTE_LABEL[entry.type],
      note: entry.note,
      photoUrls: entry.photoUrls.filter((url) => !shown.has(url)),
    }));
}

export interface CommentRow {
  author: string;
  body: string;
  isInternal: boolean;
}

/** One entry on a request's thread: something that happened to it, or a message about it. */
export type ThreadRow = { at: string } & ({ kind: 'step'; step: ActivityRow } | { kind: 'comment'; comment: CommentRow });

/** What happened to a request and what was said about it, oldest first. */
export function threadRows(request: StaffMaintenanceRequest): ThreadRow[] {
  const steps = activityRows(request).map((step): ThreadRow => ({ kind: 'step', at: step.at, step }));
  const comments = (request.comments ?? []).map(
    ({ createdAt, byResident, by, body, isInternal }): ThreadRow => ({
      kind: 'comment',
      at: createdAt,
      comment: { author: byResident ? requestResidentName(request) : (by?.name ?? 'Staff'), body, isInternal },
    }),
  );
  return [...steps, ...comments].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function activityActor(entry: MaintenanceTimelineEntry, request: StaffMaintenanceRequest): string {
  if (entry.byResident) return requestResidentName(request);
  return entry.by?.name ?? 'staff';
}

/** Fills what a request from before these fields, or an API not yet updated, leaves out. */
export function withLifecycleDefaults(request: ApiMaintenanceRequest): StaffMaintenanceRequest {
  return {
    ...request,
    resolutionPhotoUrls: request.resolutionPhotoUrls ?? [],
    reopenPhotoUrls: request.reopenPhotoUrls ?? [],
    cancelReason: request.cancelReason ?? null,
    reopenNote: request.reopenNote ?? null,
    cancelledAt: request.cancelledAt ?? null,
    reopenedAt: request.reopenedAt ?? null,
    cancelledByResident: request.cancelledByResident ?? false,
    reopenedByResident: request.reopenedByResident ?? false,
    cancelledBy: request.cancelledBy ?? null,
    reopenedBy: request.reopenedBy ?? null,
    timeline: request.timeline ?? timelineFromDates(request),
    comments: request.comments ?? null,
    latestReply: request.latestReply ?? null,
  };
}

function timelineFromDates(request: ApiMaintenanceRequest): MaintenanceTimelineEntry[] {
  const staffStep = (
    type: MaintenanceTimelineType,
    at: string | null,
    by: MaintenanceRequestActor | null,
    note: string | null = null,
  ): MaintenanceTimelineEntry[] => (at ? [{ type, at, by, byResident: false, note, photoUrls: [] }] : []);

  return [
    { type: 'CREATED', at: request.createdAt, by: null, byResident: true, note: null, photoUrls: [] },
    ...staffStep('STARTED', request.startedAt, request.startedBy),
    ...staffStep('RESOLVED', request.resolvedAt, request.resolvedBy, request.resolveNote),
  ];
}

export function viewStatus(view: RequestView): MaintenanceRequestStatus | undefined {
  return view === 'ALL' ? undefined : view;
}

export function requestResidentName(request: Pick<MaintenanceRequest, 'resident'>): string {
  return `${request.resident.firstName} ${request.resident.lastName}`.trim();
}

export function requestUnitLabel(request: Pick<MaintenanceRequest, 'unit'>): string {
  return `Unit ${request.unit.unitNo} · ${request.unit.property.name}`;
}

export function photoCountLabel(count: number): string {
  return count === 1 ? '1 photo' : `${count} photos`;
}

export function requestEmptyState(
  view: RequestView,
  propertyFiltered: boolean,
): { icon: IconName; heading: string; description: string } {
  const elsewhere = 'Nothing here for this property. Choose All properties to see the rest.';
  switch (view) {
    case 'OPEN':
      return {
        icon: 'inbox',
        heading: 'No open requests',
        description: propertyFiltered ? elsewhere : 'New requests from Residence Care show up here.',
      };
    case 'IN_PROGRESS':
      return {
        icon: 'wrench',
        heading: 'Nothing in progress',
        description: propertyFiltered
          ? elsewhere
          : 'Start an open request and it stays here until you resolve it.',
      };
    case 'RESOLVED':
      return {
        icon: 'check-circle',
        heading: 'No resolved requests',
        description: propertyFiltered
          ? elsewhere
          : 'Resolved requests stay here, with any note you left the tenant.',
      };
    case 'CANCELLED':
      return {
        icon: 'ban',
        heading: 'No cancelled requests',
        description: propertyFiltered ? elsewhere : 'Requests you or the tenant cancel stay here, with the reason.',
      };
    default:
      return {
        icon: 'wrench',
        heading: 'No maintenance requests yet',
        description: propertyFiltered
          ? elsewhere
          : 'When a tenant files a request in Residence Care, it shows up here as Open.',
      };
  }
}

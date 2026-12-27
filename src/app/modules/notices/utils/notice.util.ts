import { format } from 'date-fns';

import type { Announcement, AnnouncementStatus } from '../../../core/models/announcement.types';
import type { IconName } from '../../../shared/ui/icon/icon-set';
import { parseApiDate } from '../../../shared/utils/date.util';

/** The API's limits. */
export const NOTICE_TITLE_MAX = 120;
export const NOTICE_BODY_MAX = 4000;
export const NOTICE_UNITS_MAX = 200;

export const EVERY_PROPERTY_LABEL = 'Every property';

/** A longer message, or one with more lines, starts out shortened in the list. */
const SHORT_BODY_CHARACTERS = 240;
const SHORT_BODY_LINES = 3;

export function isLongBody(body: string): boolean {
  return body.length > SHORT_BODY_CHARACTERS || body.split('\n').length > SHORT_BODY_LINES;
}

/** Unit numbers a row names before it counts the rest. */
const UNITS_NAMED = 4;

export function unitsLabel(unitNos: readonly string[]): string {
  if (unitNos.length === 1) return `Unit ${unitNos[0]}`;
  const named = unitNos.slice(0, UNITS_NAMED).join(', ');
  const rest = unitNos.length - UNITS_NAMED;
  return rest > 0 ? `Units ${named}, and ${rest} more` : `Units ${named}`;
}

/** Who gets the notice: "Every property", "Brickstone", or "Brickstone · Units 101, 102". */
export function audienceLabel({ property, units }: Pick<Announcement, 'property' | 'units'>): string {
  if (!property) return EVERY_PROPERTY_LABEL;
  if (units.length === 0) return property.name;
  return `${property.name} · ${unitsLabel(units.map((unit) => unit.unitNo))}`;
}

/** Who a notice reaches, as the end of a sentence. */
export function audiencePhrase({ property, units }: Pick<Announcement, 'property' | 'units'>): string {
  if (!property) return 'tenants at every property';
  if (units.length === 0) return `tenants at ${property.name}`;
  return `tenants in ${units.length === 1 ? 'one unit' : `${units.length} units`} at ${property.name}`;
}

const day = (value: string) => format(new Date(value), 'MMM d, yyyy');
const lastDay = (value: string) => format(parseApiDate(value), 'MMM d, yyyy');

/** The dates that matter for a notice in its state, in the order they happened. */
export function noticeDates(notice: Announcement): string[] {
  const published = notice.publishedAt ? [`Published ${day(notice.publishedAt)}`] : [];
  const edited = notice.editedAt ? [`Edited ${day(notice.editedAt)}`] : [];
  switch (notice.status) {
    case 'DRAFT':
      return [`Created ${day(notice.createdAt)}`, ...(notice.expiresOn ? [`Shows until ${lastDay(notice.expiresOn)}`] : [])];
    case 'ACTIVE':
      return [
        ...published,
        ...edited,
        notice.expiresOn ? `Shows until ${lastDay(notice.expiresOn)}` : 'Shows until you remove it',
      ];
    case 'EXPIRED':
      return [...published, ...edited, ...(notice.expiresOn ? [`Last shown ${lastDay(notice.expiresOn)}`] : [])];
    case 'REMOVED':
      return [...published, ...edited, ...(notice.removedAt ? [`Removed ${day(notice.removedAt)}`] : [])];
  }
}

interface EmptyCopy {
  icon: IconName;
  heading: string;
  description: string;
}

const EMPTY_COPY: Record<AnnouncementStatus, EmptyCopy> = {
  ACTIVE: {
    icon: 'megaphone',
    heading: 'No notices up right now',
    description: 'Tell tenants about repairs, schedules, or house rules. They read it in Residence Care.',
  },
  DRAFT: {
    icon: 'file-edit',
    heading: 'No drafts',
    description: 'Save a notice as a draft to finish it later. Tenants see it only once you publish it.',
  },
  EXPIRED: {
    icon: 'calendar-clock',
    heading: 'No expired notices',
    description: 'A notice moves here the day after its last day.',
  },
  REMOVED: {
    icon: 'trash',
    heading: 'No removed notices',
    description: 'Notices you remove stay here so you can look back at what they said.',
  },
};

export function noticeEmptyState(status: AnnouncementStatus, isPropertyFiltered: boolean): EmptyCopy {
  const copy = EMPTY_COPY[status];
  return isPropertyFiltered
    ? { ...copy, description: 'Nothing here for this property. Choose All properties to see the rest.' }
    : copy;
}

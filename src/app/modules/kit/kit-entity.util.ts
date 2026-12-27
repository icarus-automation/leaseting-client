import type { IconName } from '../../shared/ui/icon/icon-set';
import type { BadgeTone } from '../../shared/ui/status-badge/status-badge';
import type { KitEntity, KitEntityType } from './kit-chat.types';

export interface KitEntityChip {
  key: string;
  icon: IconName;
  label: string;
  sublabel: string | null;
  /** An amount is never cut short. Any other sublabel gives way before the label does. */
  keepSublabel: boolean;
  status: { label: string; tone: BadgeTone } | null;
  /** Router commands. */
  link: string[];
  /** What a screen reader hears for the whole chip. */
  description: string;
}

/** The record types that have a page. `work_order` and `payment_submission` are reserved, with nowhere to go yet. */
const OPENABLE: Partial<Record<KitEntityType, { name: string; icon: IconName; path: string }>> = {
  bill: { name: 'bill', icon: 'wallet', path: '/bills' },
  tenant: { name: 'tenant', icon: 'user', path: '/residents' },
  lease: { name: 'lease', icon: 'file-edit', path: '/leases' },
  property: { name: 'property', icon: 'building', path: '/properties' },
  unit: { name: 'property for unit', icon: 'home', path: '/properties' },
};

const STATUSES: Record<string, { label: string; tone: BadgeTone }> = {
  OVERDUE: { label: 'Overdue', tone: 'destructive' },
  UNPAID: { label: 'Unpaid', tone: 'warning' },
  PAID: { label: 'Paid', tone: 'success' },
  ACTIVE: { label: 'Active', tone: 'success' },
  UPCOMING: { label: 'Upcoming', tone: 'warning' },
  EXPIRED: { label: 'Ended', tone: 'neutral' },
  TERMINATED: { label: 'Terminated', tone: 'destructive' },
  OCCUPIED: { label: 'Occupied', tone: 'success' },
  VACANT: { label: 'Vacant', tone: 'vacant' },
};

/** An id is one path segment: never a path of its own. */
export const RECORD_ID = /^[\w-]+$/;

/**
 * A message's records as the API sent them. Missing before the API had them,
 * and anything unreadable is left out rather than drawn as a dead chip.
 */
export function readEntities(value: unknown): KitEntity[] {
  if (!Array.isArray(value)) return [];
  return value.map(readEntity).filter((entity): entity is KitEntity => entity !== null);
}

/** One chip per record that has a page to open. */
export function entityChips(entities: KitEntity[]): KitEntityChip[] {
  return entities.flatMap((entity) => {
    const target = OPENABLE[entity.type];
    // A unit has no page of its own: it opens on its property's.
    const id = entity.type === 'unit' ? entity.propertyId : entity.id;
    if (!target || !id) return [];

    const status = entity.status ? (STATUSES[entity.status] ?? null) : null;
    const details = [entity.label, entity.sublabel, status?.label].filter(Boolean).join(', ');
    return [
      {
        key: `${entity.type}:${entity.id}`,
        icon: target.icon,
        label: entity.label,
        sublabel: entity.sublabel ?? null,
        keepSublabel: entity.type === 'bill',
        status,
        link: [target.path, id],
        description: `Open ${target.name}: ${details}`,
      },
    ];
  });
}

function readEntity(entry: unknown): KitEntity | null {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const { type, id, label, sublabel, status, propertyId } = entry as Record<string, unknown>;
  if (typeof type !== 'string' || !Object.hasOwn(OPENABLE, type)) return null;
  if (typeof id !== 'string' || !RECORD_ID.test(id) || typeof label !== 'string' || !label) return null;

  const read: KitEntity = { type: type as KitEntityType, id, label };
  if (typeof sublabel === 'string' && sublabel) read.sublabel = sublabel;
  if (typeof status === 'string' && status) read.status = status;
  if (typeof propertyId === 'string' && RECORD_ID.test(propertyId)) read.propertyId = propertyId;
  return read;
}

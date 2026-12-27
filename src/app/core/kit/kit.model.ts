import type { IconName } from '../../shared/ui/icon/icon-set';

export type KitEventType = 'RENT_OVERDUE' | 'LEASE_EXPIRING' | 'UNIT_VACANT';

export type KitSeverity = 'INFO' | 'WARNING' | 'URGENT';

export interface KitEvent {
  id: string;
  type: KitEventType;
  severity: KitSeverity;
  message: string;
  flavor: string | null;
  entityType: string;
  entityId: string;
  createdAt: string;
}

/**
 * How Kit feels about the top active event. WARNING and URGENT are both
 * `concern`: how urgent it is shows in the badge colour and the copy.
 */
export type KitMood = 'neutral' | 'concern' | 'happy' | 'thinking';

/**
 * Still Kit, rendered from frames of `public/kit/kit.riv` and framed like the
 * live canvas (the whole artboard, contained and centred), so one can stand in
 * for the other: while the animation loads, for reduced motion, or when it
 * cannot load. Frames: neutral is the idle, concern is `remind` at 3.6 s,
 * happy is `celebrate` at 2.9 s, thinking is `think` at 2.0 s.
 */
export const KIT_ART: Record<KitMood, string> = {
  neutral: '/kit/still/neutral.webp',
  concern: '/kit/still/concern.webp',
  happy: '/kit/still/happy.webp',
  thinking: '/kit/still/thinking.webp',
};

/**
 * Kit from the waist up, cropped from the same frames to fill a circle: chat
 * avatars and the floating badge. Thinking uses `think` at 0.9 s, before the
 * thought bubble, which a crop this tight would cut apart.
 */
export const KIT_HEAD_ART: Record<KitMood, string> = {
  neutral: '/kit/head/neutral.webp',
  concern: '/kit/head/concern.webp',
  happy: '/kit/head/happy.webp',
  thinking: '/kit/head/thinking.webp',
};

export const KIT_SEVERITY_LABELS: Record<KitSeverity, string> = {
  URGENT: 'Needs attention now',
  WARNING: 'Coming up',
  INFO: 'Heads up',
};

export const KIT_SEVERITY_ICONS: Record<KitSeverity, IconName> = {
  URGENT: 'exclamation-circle',
  WARNING: 'clock',
  INFO: 'info-circle',
};

export const KIT_SEVERITY_TONES: Record<KitSeverity, string> = {
  URGENT: 'text-destructive',
  WARNING: 'text-warning',
  INFO: 'text-primary',
};

export interface KitEventLink {
  commands: string[];
}

export function kitEventLink(event: KitEvent): KitEventLink {
  switch (event.entityType) {
    case 'Resident':
      return { commands: ['/residents', event.entityId] };
    case 'Property':
      return { commands: ['/properties', event.entityId] };
    default:
      return { commands: ['/dashboard'] };
  }
}

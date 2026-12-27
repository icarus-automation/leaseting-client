import type { AuthService } from '../../core/auth/auth.service';
import type { Permission } from '../../core/auth/permissions';
import { DOCS_URL } from '../../core/config/docs';
import { REPORT_ENTRIES } from '../../modules/reports/report-catalog';
import { SETTINGS_GROUPS } from '../../modules/settings/settings-nav';
import type { IconName } from '../../shared/ui/icon/icon-set';
import { NAV_SECTIONS, SETTINGS_NAV, canOpenNavPage, type NavItem } from '../sidebar/nav-sections';

/** Two letters pressed in turn. Add a letter here to give another command a shortcut. */
export type CommandKeys = readonly ['N', 'B' | 'P' | 'T'];

interface CommandBase {
  id: string;
  label: string;
  hint?: string;
  icon: IconName;
  group: 'Actions' | 'Go to';
  keywords: string;
  keys?: CommandKeys;
  /** Listed once someone types, so the opening list stays short. */
  searchOnly?: true;
  /** Every code the destination asks for. Without them the command isn't offered. */
  permissions?: readonly Permission[];
  /** The destination opens with any one of these, as Reports does with any report. */
  anyPermissions?: readonly Permission[];
  /** It reaches every property (adding one), so it isn't offered to someone limited to some. */
  needsEveryProperty?: boolean;
}

interface RouteCommand extends CommandBase {
  route: string;
  queryParams?: Record<string, string>;
  href?: never;
}

/** A page outside the app, opened in a new tab. */
interface ExternalCommand extends CommandBase {
  href: string;
  route?: never;
  queryParams?: never;
}

export type Command = RouteCommand | ExternalCommand;

/** Words people search by that a page's own label and description leave out, by route or address. */
const SEARCH_WORDS: Record<string, string> = {
  '/dashboard': 'home overview start',
  '/calendar': 'schedule agenda dates lease expiry bills due onboarding move in',
  '/kit': 'kit chat ask',
  '/properties': 'buildings portfolio floors units',
  '/residents': 'people renters residents',
  '/leases': 'contracts agreements rent',
  '/bills': 'payments charges rent utilities invoices',
  '/bills/soa': 'soa statement of account balance tenant owner send',
  '/bills/submissions': 'payment reviews residence care proof',
  '/work-orders': 'maintenance repairs tickets',
  '/notices': 'announcements advisory tenants message residence care',
  '/parking': 'parking monitoring occupancy spaces vehicles attendants activity void shift cash',
  '/parking-passes': 'monthly pass plate holder renew refund',
  '/reports': 'analytics occupancy export catalog',
  '/reports/revenue-by-resident': 'money in',
  '/reports/ar-aging-summary': 'who owes you receivables overdue',
  '/reports/ar-aging-detail': 'who owes you days late',
  '/reports/delinquency': 'chronic reminders',
  '/audit-log': 'audit history changes who changed roles invitations property access',
  [DOCS_URL]: 'articles help docs guides',
  '/settings': 'organization team preferences',
  '/settings/account': 'my account password sign in google email letter keys hotkeys',
  '/settings/users': 'team staff people members invite roles access deactivate',
};

const ACTIONS: Command[] = [
  {
    id: 'act-new-property',
    label: 'New property',
    hint: 'Create',
    icon: 'plus',
    group: 'Actions',
    keywords: 'add create building register',
    keys: ['N', 'P'],
    route: '/properties',
    queryParams: { create: '1' },
    permissions: ['properties:manage'],
    needsEveryProperty: true,
  },
  {
    id: 'act-new-resident',
    label: 'Onboard tenant',
    hint: 'Create',
    icon: 'user-plus',
    group: 'Actions',
    keywords: 'add create renter person new tenant onboarding move in',
    keys: ['N', 'T'],
    route: '/residents',
    queryParams: { create: '1' },
    permissions: ['leases:manage', 'residents:manage'],
  },
  {
    id: 'act-new-bill',
    label: 'New bill',
    hint: 'Create',
    icon: 'plus-circle',
    group: 'Actions',
    keywords: 'add create charge rent utility invoice',
    keys: ['N', 'B'],
    route: '/bills',
    queryParams: { create: '1' },
    permissions: ['bills:manage'],
  },
  {
    id: 'act-new-notice',
    label: 'New building notice',
    hint: 'Create',
    icon: 'megaphone',
    group: 'Actions',
    keywords: 'add create announcement advisory tenants message',
    route: '/notices',
    queryParams: { create: '1' },
    permissions: ['announcements:manage'],
    searchOnly: true,
  },
  {
    id: 'act-unpaid-bills',
    label: 'View unpaid bills',
    hint: 'Filter',
    icon: 'exclamation-circle',
    group: 'Actions',
    keywords: 'overdue outstanding due money',
    route: '/bills',
    queryParams: { status: 'UNPAID' },
    permissions: ['bills:view'],
  },
];

function pageCommand(item: NavItem): Command {
  const target = item.external ? item.href : item.route;
  const base = {
    id: `nav-${target}`,
    label: item.label,
    icon: item.icon,
    group: 'Go to' as const,
    keywords: SEARCH_WORDS[target] ?? '',
  };
  return item.external
    ? { ...base, hint: 'New tab', href: item.href }
    : { ...base, route: item.route, permissions: item.permissions, anyPermissions: item.anyPermissions };
}

function reportCommands(): Command[] {
  return REPORT_ENTRIES.flatMap((entry) => {
    if (entry.route === null) return [];
    const route = `/reports/${entry.route}`;
    return {
      id: `nav-${route}`,
      label: entry.title,
      hint: 'Report',
      icon: entry.icon,
      group: 'Go to' as const,
      keywords: `${entry.keywords} ${SEARCH_WORDS[route] ?? ''}`,
      searchOnly: true as const,
      route,
      anyPermissions: entry.permissions,
    };
  });
}

function settingsCommands(): Command[] {
  return SETTINGS_GROUPS.flatMap((group) =>
    group.cards
      .filter((card) => !card.comingSoon)
      .map((card) => {
        const route = `/settings/${card.route}`;
        return {
          id: `nav-${route}`,
          label: card.label,
          hint: 'Settings',
          icon: card.icon,
          group: 'Go to' as const,
          keywords: `${card.description} ${SEARCH_WORDS[route] ?? ''}`,
          searchOnly: true as const,
          route,
          permissions: card.permission ? [card.permission] : [],
        };
      }),
  );
}

/**
 * Everything the palette can run. Pages come from the lists that draw the
 * sidebar, the Reports page and Settings, so a page added there is found here
 * with the same label, icon and permissions. Only actions are written by hand.
 */
export const COMMANDS: readonly Command[] = [
  ...ACTIONS,
  ...NAV_SECTIONS.flatMap((section) => section.items.filter((item) => !item.comingSoon).map(pageCommand)),
  pageCommand(SETTINGS_NAV),
  ...reportCommands(),
  ...settingsCommands(),
];

/** The commands the session's permissions open; Settings only while one of its pages is open. */
export function availableCommands(
  auth: Pick<AuthService, 'can' | 'canAll' | 'canAny' | 'hasEveryProperty'>,
): Command[] {
  return COMMANDS.filter(
    (command) =>
      auth.canAll(command.permissions ?? []) &&
      auth.canAny(command.anyPermissions ?? []) &&
      (!command.needsEveryProperty || auth.hasEveryProperty()) &&
      (command.route !== SETTINGS_NAV.route || canOpenNavPage(command.route, (code) => auth.can(code))),
  );
}

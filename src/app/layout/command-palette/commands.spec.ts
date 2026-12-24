import { signal } from '@angular/core';

import type { Permission } from '../../core/auth/permissions';
import { REPORT_ENTRIES, isAvailable } from '../../modules/reports/report-catalog';
import { SETTINGS_GROUPS } from '../../modules/settings/settings-nav';
import { NAV_SECTIONS } from '../sidebar/nav-sections';
import { COMMANDS, availableCommands } from './commands';

describe('palette commands', () => {
  const session = (held: readonly Permission[] | null, everyProperty = true) => {
    const can = (code: Permission) => held?.includes(code) ?? true;
    return {
      can,
      canAll: (codes: readonly Permission[]) => codes.every(can),
      canAny: (codes: readonly Permission[]) => codes.length === 0 || codes.some(can),
      hasEveryProperty: signal(everyProperty),
    };
  };
  const targets = (auth: ReturnType<typeof session>) => availableCommands(auth).map((command) => command.route ?? command.href);

  it('finds every sidebar page, available report and settings page', () => {
    const found = targets(session(null));

    for (const item of NAV_SECTIONS.flatMap((section) => section.items)) {
      expect(found).toContain(item.external ? item.href : item.route);
    }
    for (const entry of REPORT_ENTRIES.filter(isAvailable)) expect(found).toContain(`/reports/${entry.route}`);
    for (const card of SETTINGS_GROUPS.flatMap((group) => group.cards)) expect(found).toContain(`/settings/${card.route}`);
    expect(found).toContain('/settings');
  });

  it('offers a parking-only session no leasing or money page', () => {
    const found = targets(session(['parking:view']));

    expect(found).toEqual(expect.arrayContaining(['/dashboard', '/parking', '/parking-passes', '/settings/rate-plans']));
    for (const route of ['/properties', '/residents', '/leases', '/bills', '/bills/soa', '/reports', '/settings/late-fees']) {
      expect(found).not.toContain(route);
    }
  });

  it('keeps New property from someone limited to some properties', () => {
    const ids = availableCommands(session(null, false)).map((command) => command.id);

    expect(ids).not.toContain('act-new-property');
    expect(ids).toContain('act-new-bill');
  });

  it('gives each command its own id and each shortcut to one command', () => {
    const ids = COMMANDS.map((command) => command.id);
    const keys = COMMANDS.flatMap((command) => (command.keys ? [command.keys.join(' ')] : []));

    expect(new Set(ids).size).toBe(ids.length);
    expect(keys).toEqual(['N P', 'N T', 'N B']);
  });
});

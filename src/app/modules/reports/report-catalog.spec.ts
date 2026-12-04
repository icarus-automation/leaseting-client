import { REPORT_PERMISSIONS, type ReportPermission } from '../../core/auth/permissions';
import { navItemOpensFor, NAV_SECTIONS } from '../../layout/sidebar/nav-sections';
import { REPORT_ENTRIES, isAvailable, isListedFor } from './report-catalog';
import { REPORTS_ROUTES } from './reports.routes';

const holding = (codes: readonly ReportPermission[]) => (code: ReportPermission) => codes.includes(code);

describe('report catalog permissions', () => {
  it('names the codes that open every available report, and none for a report still to come', () => {
    for (const entry of REPORT_ENTRIES) {
      if (isAvailable(entry)) expect({ key: entry.key, codes: entry.permissions?.length ?? 0 }).not.toEqual({ key: entry.key, codes: 0 });
      else expect(entry.permissions).toBeUndefined();
    }
  });

  it('gives every report page a route guard', () => {
    const pages = REPORTS_ROUTES.filter((route) => route.path !== '');

    expect(pages.length).toBe(REPORT_ENTRIES.filter(isAvailable).length);
    for (const page of pages) expect({ path: page.path, guarded: (page.canActivate ?? []).length }).toEqual({ path: page.path, guarded: 1 });
  });

  it('lists parking reports, and no leasing or financial report, to parking-report-only staff', () => {
    const listed = REPORT_ENTRIES.filter(isAvailable).filter((entry) => isListedFor(entry, holding(['reports:view_parking'])));

    expect(listed.map((entry) => entry.group)).toEqual(listed.map(() => 'parking'));
    expect(listed.map((entry) => entry.key)).toEqual([
      'parking-revenue',
      'parking-shift-cash-variance',
      'parking-void-audit',
      'parking-active-passes',
      'parking-pass-payments',
      'parking-unpaid-pass-bills',
    ]);
  });

  it('lists Portfolio Overview with any one of its sections', () => {
    const overview = REPORT_ENTRIES.find((entry) => entry.key === 'portfolio-overview')!;

    expect(isListedFor(overview, holding(['reports:view_occupancy']))).toBe(true);
    expect(isListedFor(overview, holding(['reports:view_parking']))).toBe(false);
  });

  it('lists every available report to someone holding every report code', () => {
    const listed = REPORT_ENTRIES.filter((entry) => isListedFor(entry, holding(REPORT_PERMISSIONS)));

    expect(listed).toEqual(REPORT_ENTRIES);
  });

  it('shows the Reports link with any one report code', () => {
    const reports = NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.label === 'Reports')!;

    expect(navItemOpensFor(reports, (code) => code === 'reports:view_parking')).toBe(true);
    expect(navItemOpensFor(reports, (code) => code === 'bills:view')).toBe(false);
  });
});

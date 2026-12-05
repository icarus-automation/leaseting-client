import { createChartScene, renderChartSvg } from '@tanstack/charts';

import type {
  ParkingRevenueTrendPoint,
  ParkingRevenueTrends,
} from '../../../../core/models/parking-overview.types';
import {
  buildRevenueTrendsChart,
  revenueAxisLabels,
  revenueTooltip,
  revenueTrendRows,
  trendAxisMoney,
} from './revenue-trends.chart';

function day(bucket: string, revenue: string, sessionRevenue = revenue, passRevenue = '0.00'): ParkingRevenueTrendPoint {
  return { bucket, startsOn: bucket, endsOn: bucket, sessionRevenue, passRevenue, revenue };
}

function trends(overrides: Partial<ParkingRevenueTrends> = {}): ParkingRevenueTrends {
  return {
    granularity: 'daily',
    from: '2026-12-01',
    to: '2026-12-03',
    total: '1500.50',
    points: [day('2026-12-01', '0.00'), day('2026-12-02', '1620.50', '120.50', '1500.00'), day('2026-12-03', '-120.00', '80.00', '-200.00')],
    ...overrides,
  };
}

/** The chart as SVG text, the way the browser host would paint it at this size. */
function svgOf(data: ParkingRevenueTrends): string {
  const definition = buildRevenueTrendsChart(data);
  if (!definition) throw new Error('no chart');
  return renderChartSvg(createChartScene(definition as never, { width: 520, height: 224 }), { ariaLabel: 'Revenue' });
}

function texts(svg: string): string[] {
  return [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]);
}

describe('revenue trend chart', () => {
  it('plots every bucket, an empty one at zero and a refund below it', () => {
    const rows = revenueTrendRows(trends());

    expect(rows.map((row) => [row.bucket, row.revenue])).toEqual([
      ['2026-12-01', 0],
      ['2026-12-02', 1620.5],
      ['2026-12-03', -120],
    ]);
    expect(rows[1].label).toBe('Wed 2 Dec');
    expect(texts(svgOf(trends()))).toEqual(expect.arrayContaining(['1 Dec', '3 Dec', '-₱500', '₱0', '₱2K']));
  });

  it('paints the line and its wash in the first series token, on hairline grid', () => {
    const svg = svgOf(trends());

    expect(svg).toContain('stroke="var(--chart-1)"');
    expect(svg).toContain('fill="var(--chart-1)"');
    expect(svg).toContain('stroke="var(--border)"');
    expect(svg).not.toMatch(/#[0-9a-f]{6}/i);
  });

  it('keeps zero at the bottom when the whole range is empty', () => {
    const flat = trends({ total: '0.00', points: [day('2026-12-01', '0.00'), day('2026-12-02', '0.00')] });

    expect(texts(svgOf(flat)).filter((text) => text.startsWith('₱'))).toEqual(['₱0']);
  });

  it('names a month bucket and a clipped week', () => {
    const monthly = trends({
      granularity: 'monthly',
      points: [{ ...day('2025-12', '10.00'), startsOn: '2025-12-01', endsOn: '2025-12-31' }, { ...day('2026-01', '20.00'), startsOn: '2026-01-01', endsOn: '2026-01-31' }],
    });
    expect(revenueTrendRows(monthly).map((row) => row.label)).toEqual(['December 2025', 'January 2026']);
    expect([...revenueAxisLabels(monthly).values()]).toEqual(['Dec 25', 'Jan 26']);

    const weekly = trends({
      granularity: 'weekly',
      points: [{ ...day('2026-11-30', '10.00'), startsOn: '2026-12-01', endsOn: '2026-12-06' }],
    });
    expect(revenueTrendRows(weekly)[0].label).toBe('1 Dec to 6 Dec');
  });

  it('labels a long series at one even step from its first bucket', () => {
    const days = Array.from({ length: 30 }, (_, index) =>
      day(`2026-11-${String(index + 1).padStart(2, '0')}`, String(index * 10)),
    );
    expect([...revenueAxisLabels(trends({ points: days })).values()]).toEqual(['1 Nov', '7 Nov', '13 Nov', '19 Nov', '25 Nov']);

    const months = Array.from({ length: 12 }, (_, index) => {
      const bucket = `2026-${String(index + 1).padStart(2, '0')}`;
      return { ...day(bucket, '10.00'), startsOn: `${bucket}-01`, endsOn: `${bucket}-28` };
    });
    expect([...revenueAxisLabels(trends({ granularity: 'monthly', points: months })).values()]).toEqual([
      'Jan',
      'Mar',
      'May',
      'Jul',
      'Sep',
      'Nov',
    ]);
  });

  it('reads the bucket, its revenue, and what made it up in the tooltip', () => {
    const row = revenueTrendRows(trends())[1];

    expect(revenueTooltip(row)).toEqual({
      title: 'Wed 2 Dec',
      rows: [
        { label: 'Revenue', value: '₱1,620.50', color: 'var(--chart-1)' },
        { label: 'Sessions', value: '₱120.50' },
        { label: 'Passes', value: '₱1,500.00' },
      ],
    });
  });

  it('shortens axis money and returns no chart without buckets', () => {
    expect(trendAxisMoney(0)).toBe('₱0');
    expect(trendAxisMoney(420)).toBe('₱420');
    expect(trendAxisMoney(2100)).toBe('₱2.1K');
    expect(trendAxisMoney(-1_500_000)).toBe('-₱1.5M');
    expect(buildRevenueTrendsChart(trends({ points: [] }))).toBeNull();
  });
});

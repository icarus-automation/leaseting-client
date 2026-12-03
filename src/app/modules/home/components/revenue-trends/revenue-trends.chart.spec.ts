import type {
  ParkingRevenueTrendPoint,
  ParkingRevenueTrends,
} from '../../../../core/models/parking-overview.types';
import { buildRevenueChart, trendAxisMoney, trendRangeLabel } from './revenue-trends.chart';

function point(overrides: Partial<ParkingRevenueTrendPoint> = {}): ParkingRevenueTrendPoint {
  return {
    bucket: '2026-12-01',
    startsOn: '2026-12-01',
    endsOn: '2026-12-01',
    sessionRevenue: '0.00',
    passRevenue: '0.00',
    revenue: '0.00',
    ...overrides,
  };
}

function trends(overrides: Partial<ParkingRevenueTrends> = {}): ParkingRevenueTrends {
  return {
    granularity: 'daily',
    from: '2026-12-01',
    to: '2026-12-03',
    total: '1500.50',
    points: [
      point(),
      point({
        bucket: '2026-12-02',
        startsOn: '2026-12-02',
        endsOn: '2026-12-02',
        sessionRevenue: '120.50',
        passRevenue: '1500.00',
        revenue: '1620.50',
      }),
      point({
        bucket: '2026-12-03',
        startsOn: '2026-12-03',
        endsOn: '2026-12-03',
        sessionRevenue: '80.00',
        passRevenue: '-200.00',
        revenue: '-120.00',
      }),
    ],
    ...overrides,
  };
}

describe('revenue trend chart', () => {
  it('keeps an empty bucket on the baseline and drops a refund below it', () => {
    const model = buildRevenueChart(trends());
    expect(model).not.toBeNull();
    const chart = model!;
    const baseline = chart.ticks.find((tick) => tick.baseline);

    expect(chart.points.map((item) => item.bucket)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(chart.line.match(/[ML]/g)).toEqual(['M', 'L', 'L']);
    expect(chart.points[0].y).toBe(baseline?.y);
    expect(chart.points[0].negative).toBe(false);
    expect(chart.points[1].y).toBeLessThan(baseline!.y);
    expect(chart.points[2].y).toBeGreaterThan(baseline!.y);
    expect(chart.points[2].negative).toBe(true);
    expect(chart.negative).toBe(false);
    expect(chart.points[2].label).toBe('Thu 3 Dec');
    expect(trendRangeLabel('2026-12-01', '2026-12-03')).toBe('1 Dec 2026 to 3 Dec 2026');
    expect(chart.ticks.map((tick) => tick.label)).toContain(trendAxisMoney(0));
    expect(trendAxisMoney(0)).toBe('₱0');
    expect(trendAxisMoney(2100)).toBe('₱2.1K');
    expect(trendAxisMoney(-280)).toBe('-₱280');
  });

  it('draws a flat line when every bucket is empty', () => {
    const model = buildRevenueChart(
      trends({
        total: '0.00',
        points: [point(), point({ bucket: '2026-12-02', startsOn: '2026-12-02', endsOn: '2026-12-02' })],
      }),
    );

    expect(model!.points.every((item) => item.revenue === 0)).toBe(true);
    expect(model!.points[0].y).toBe(model!.points[1].y);
    expect(model!.points[0].y).toBeGreaterThan(70);
    expect(model!.negative).toBe(false);
  });

  it('paints a fully negative series as below zero', () => {
    const model = buildRevenueChart(
      trends({
        total: '-40.00',
        points: [
          point({ revenue: '-10.00', passRevenue: '-10.00' }),
          point({ bucket: '2026-12-02', startsOn: '2026-12-02', endsOn: '2026-12-02', revenue: '-30.00' }),
        ],
      }),
    );

    expect(model!.negative).toBe(true);
    expect(model!.points.every((item) => item.y >= model!.ticks.find((tick) => tick.baseline)!.y)).toBe(true);
  });

  it('names a month bucket and a clipped week', () => {
    const months = buildRevenueChart(
      trends({
        granularity: 'monthly',
        from: '2025-11-01',
        to: '2026-01-31',
        points: [
          point({ bucket: '2025-11', startsOn: '2025-11-01', endsOn: '2025-11-30', revenue: '10.00' }),
          point({ bucket: '2026-01', startsOn: '2026-01-01', endsOn: '2026-01-31', revenue: '0.00' }),
        ],
      }),
    );
    expect(months!.points[0].label).toBe('November 2025');
    expect(months!.points[0].axisLabel).toBe('Nov 25');
    expect(months!.points[1].axisLabel).toBe('Jan 26');

    const week = buildRevenueChart(
      trends({
        granularity: 'weekly',
        points: [
          point({
            bucket: '2026-11-30',
            startsOn: '2026-12-01',
            endsOn: '2026-12-06',
            revenue: '20.00',
          }),
        ],
      }),
    );
    expect(week!.points[0].x).toBe(50);
    expect(week!.points[0].label).toBe('1 Dec to 6 Dec');
    expect(week!.line.startsWith('M50.00')).toBe(true);
  });

  it('labels the ends of a long daily series and still plots every bucket', () => {
    const points = Array.from({ length: 30 }, (_, index) => {
      const day = String(index + 1).padStart(2, '0');
      const bucket = `2026-01-${day}`;
      return point({ bucket, startsOn: bucket, endsOn: bucket, revenue: index === 10 ? '50.00' : '0.00' });
    });
    const model = buildRevenueChart(trends({ from: '2026-01-01', to: '2026-01-30', points }));
    const labeled = model!.points.filter((item) => item.axisLabel);

    expect(model!.points).toHaveLength(30);
    expect(labeled.length).toBeLessThanOrEqual(5);
    expect(labeled[0].bucket).toBe('2026-01-01');
    expect(labeled.at(-1)?.bucket).toBe('2026-01-30');
    const covered = model!.points.reduce((sum, item) => sum + item.slotWidth, 0);
    expect(covered).toBeCloseTo(100, 0);
  });

  it('returns nothing when the API sends no buckets', () => {
    expect(buildRevenueChart(trends({ points: [], total: '0.00' }))).toBeNull();
  });
});

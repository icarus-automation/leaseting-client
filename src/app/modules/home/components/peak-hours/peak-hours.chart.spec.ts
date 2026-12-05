import { type ChartPoint, createChartScene, renderChartSvg } from '@tanstack/charts';

import type { ParkingPeakHours } from '../../../../core/models/parking-overview.types';
import {
  type PeakHourBar,
  buildPeakHoursChart,
  busiestHour,
  countTicks,
  hourLabel,
  hourRangeLabel,
  peakHourBars,
  peakSummary,
  peakTooltip,
} from './peak-hours.chart';

function peak(counts: Record<number, [number, number]> = {}): ParkingPeakHours {
  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    arrivals: counts[hour]?.[0] ?? 0,
    exits: counts[hour]?.[1] ?? 0,
  }));
  return {
    from: '2026-11-06',
    to: '2026-12-05',
    arrivals: hours.reduce((sum, slot) => sum + slot.arrivals, 0),
    exits: hours.reduce((sum, slot) => sum + slot.exits, 0),
    hours,
  };
}

function svgOf(data: ParkingPeakHours): string {
  return renderChartSvg(createChartScene(buildPeakHoursChart(data) as never, { width: 520, height: 224 }), {
    ariaLabel: 'Peak hours',
  });
}

describe('peak hours chart', () => {
  const busyDay = peak({ 7: [4, 0], 8: [12, 1], 17: [2, 9], 23: [1, 3] });

  it('draws an arrivals and an exits bar for each of the 24 hours, in the two series tokens', () => {
    const svg = svgOf(busyDay);

    expect(peakHourBars(busyDay)).toHaveLength(48);
    expect(svg.match(/fill="var\(--chart-1\)"/g)?.length).toBe(24);
    expect(svg.match(/fill="var\(--chart-2\)"/g)?.length).toBe(24);
    expect(svg).not.toMatch(/#[0-9a-f]{6}/i);
  });

  it('names every third hour on the axis and counts in whole stays', () => {
    const labels = [...svgOf(busyDay).matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]);

    expect(labels).toEqual(['12 AM', '3 AM', '6 AM', '9 AM', '12 PM', '3 PM', '6 PM', '9 PM', '0', '5', '10', '15']);
  });

  it('labels hours on a 12-hour clock, across noon and midnight', () => {
    expect([0, 9, 12, 18].map(hourLabel)).toEqual(['12 AM', '9 AM', '12 PM', '6 PM']);
    expect([0, 8, 11, 12, 23].map(hourRangeLabel)).toEqual(['12–1 AM', '8–9 AM', '11 AM–12 PM', '12–1 PM', '11 PM–12 AM']);
  });

  it('names the busiest arrival and exit hours, the earlier one on a tie', () => {
    expect(busiestHour(busyDay.hours, 'arrivals')).toBe(8);
    expect(busiestHour(peak({ 6: [3, 0], 9: [3, 0] }).hours, 'arrivals')).toBe(6);
    expect(peakSummary(busyDay)).toBe('Most arrivals 8–9 AM · most exits 5–6 PM');
    expect(peakSummary(peak({ 20: [2, 0] }))).toBe('Most arrivals 8–9 PM');
    expect(peakSummary(peak())).toBe('');
  });

  it('steps the count axis in whole numbers that clear the busiest hour', () => {
    expect(countTicks(0)).toEqual([0, 1]);
    expect(countTicks(3)).toEqual([0, 1, 2, 3]);
    expect(countTicks(12)).toEqual([0, 5, 10, 15]);
    expect(countTicks(380)).toEqual([0, 100, 200, 300, 400]);
  });

  it('lists arrivals then exits for the hour in the tooltip', () => {
    const point = (bar: PeakHourBar) => ({ datum: bar }) as ChartPoint<PeakHourBar>;

    expect(
      peakTooltip([point({ hour: 17, series: 'Exits', stays: 1240 }), point({ hour: 17, series: 'Arrivals', stays: 2 })]),
    ).toEqual({
      title: '5–6 PM',
      rows: [
        { label: 'Arrivals', value: '2', color: 'var(--chart-1)' },
        { label: 'Exits', value: '1,240', color: 'var(--chart-2)' },
      ],
    });
  });
});

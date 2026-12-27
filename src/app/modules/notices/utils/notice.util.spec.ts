import type { Announcement } from '../../../core/models/announcement.types';
import { audienceLabel, audiencePhrase, isLongBody, noticeDates, noticeEmptyState, unitsLabel } from './notice.util';

const BRICKSTONE = { id: 'prop-1', name: 'Brickstone' };
const unit = (unitNo: string) => ({ id: `unit-${unitNo}`, unitNo });

const notice = (over: Partial<Announcement> = {}): Announcement => ({
  id: 'notice-1',
  title: 'Water interruption',
  body: 'No water from 9 AM to noon.',
  status: 'ACTIVE',
  audience: 'ORGANIZATION',
  property: null,
  units: [],
  publishedAt: '2026-12-20T04:00:00.000Z',
  expiresOn: null,
  editedAt: null,
  removedAt: null,
  createdAt: '2026-12-19T04:00:00.000Z',
  updatedAt: '2026-12-20T04:00:00.000Z',
  ...over,
});

describe('who gets a notice', () => {
  it('names every property, one property, or its units', () => {
    expect(audienceLabel({ property: null, units: [] })).toBe('Every property');
    expect(audienceLabel({ property: BRICKSTONE, units: [] })).toBe('Brickstone');
    expect(audienceLabel({ property: BRICKSTONE, units: [unit('101')] })).toBe('Brickstone · Unit 101');
  });

  it('counts the units past the first few', () => {
    expect(unitsLabel(['101', '102', '103', '104'])).toBe('Units 101, 102, 103, 104');
    expect(unitsLabel(['101', '102', '103', '104', '105', '106'])).toBe('Units 101, 102, 103, 104, and 2 more');
  });

  it('reads as the end of a sentence', () => {
    expect(audiencePhrase({ property: null, units: [] })).toBe('tenants at every property');
    expect(audiencePhrase({ property: BRICKSTONE, units: [] })).toBe('tenants at Brickstone');
    expect(audiencePhrase({ property: BRICKSTONE, units: [unit('101')] })).toBe('tenants in one unit at Brickstone');
    expect(audiencePhrase({ property: BRICKSTONE, units: [unit('101'), unit('102')] })).toBe(
      'tenants in 2 units at Brickstone',
    );
  });
});

describe('noticeDates', () => {
  it('says how long an active notice stays up, and that it was edited', () => {
    expect(noticeDates(notice())).toEqual(['Published Dec 20, 2026', 'Shows until you remove it']);
    expect(noticeDates(notice({ expiresOn: '2026-12-31', editedAt: '2026-12-21T04:00:00.000Z' }))).toEqual([
      'Published Dec 20, 2026',
      'Edited Dec 21, 2026',
      'Shows until Dec 31, 2026',
    ]);
  });

  it('gives a draft, an expired notice, and a removed one their own dates', () => {
    expect(noticeDates(notice({ status: 'DRAFT', publishedAt: null }))).toEqual(['Created Dec 19, 2026']);
    expect(noticeDates(notice({ status: 'EXPIRED', expiresOn: '2026-12-24' }))).toEqual([
      'Published Dec 20, 2026',
      'Last shown Dec 24, 2026',
    ]);
    expect(noticeDates(notice({ status: 'REMOVED', publishedAt: null, removedAt: '2026-12-22T04:00:00.000Z' }))).toEqual([
      'Removed Dec 22, 2026',
    ]);
  });
});

it('shortens a message by its length or its lines', () => {
  expect(isLongBody('Short.')).toBe(false);
  expect(isLongBody('x'.repeat(241))).toBe(true);
  expect(isLongBody('a\nb\nc\nd')).toBe(true);
});

it('points an empty tab with a property chosen at the other properties', () => {
  expect(noticeEmptyState('ACTIVE', false).heading).toBe('No notices up right now');
  expect(noticeEmptyState('ACTIVE', true).description).toContain('All properties');
});

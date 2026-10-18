import { strings } from '@/lib/strings';

import { daysBetween, dayNumber, parseISODate, toISODate, withDate, withTime } from '../dates';
import { dbErrorMessage } from '../errors';
import { validateTrip } from '../validation';

const e = strings.trips.errors;

describe('dates', () => {
  it('round-trips local calendar dates', () => {
    expect(toISODate(parseISODate('2026-03-29'))).toBe('2026-03-29');
    expect(toISODate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('counts calendar days, including across a daylight-saving change', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-05-03', '2026-05-01')).toBe(-2);
    expect(dayNumber('2026-05-01', '2026-05-01')).toBe(1);
  });

  it('combines a date and a time without changing the other part', () => {
    const base = new Date(2026, 4, 1, 9, 30);
    expect(withDate(base, new Date(2026, 4, 3))).toEqual(new Date(2026, 4, 3, 9, 30));
    expect(withTime(base, new Date(2000, 0, 1, 18, 5))).toEqual(new Date(2026, 4, 1, 18, 5));
  });

  it('rejects malformed dates', () => {
    expect(() => parseISODate('May 1')).toThrow();
  });
});

describe('validateTrip', () => {
  const input = {
    title: 'Portugal',
    description: '',
    startDate: '2026-05-01',
    endDate: '2026-05-03',
    visibility: 'private' as const,
  };

  it('accepts a valid trip, ongoing or finished', () => {
    expect(validateTrip(input)).toEqual({});
    expect(validateTrip({ ...input, endDate: null })).toEqual({});
  });

  it('requires a title of at most 120 characters', () => {
    expect(validateTrip({ ...input, title: '   ' })).toEqual({ title: e.titleRequired });
    expect(validateTrip({ ...input, title: 'x'.repeat(121) })).toEqual({ title: e.titleTooLong });
  });

  it('rejects an end date before the start date', () => {
    expect(validateTrip({ ...input, endDate: '2026-04-30' })).toEqual({
      endDate: e.endBeforeStart,
    });
  });
});

describe('dbErrorMessage', () => {
  it('explains a start date that would leave steps before Day 1', () => {
    expect(dbErrorMessage({ code: '23514' })).toBe(e.startAfterSteps);
  });

  it('never shows raw server text', () => {
    expect(dbErrorMessage({ code: 'XX000', message: 'internal detail' })).toBe(
      strings.common.somethingWentWrong,
    );
    expect(dbErrorMessage({ message: 'Network request failed' })).toBe(strings.common.networkError);
  });
});

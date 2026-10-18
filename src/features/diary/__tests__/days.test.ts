import type { DayGroup } from '../../steps/grouping';
import type { Step } from '../../steps/types';
import { buildDiaryDays, buildTimeline, initialDayIndex, MAX_DIARY_DAYS } from '../days';

const step = (id: string, arrivedAt: string): Step => ({
  id,
  tripId: 't1',
  tripDayId: null,
  lat: 0,
  lng: 0,
  title: id,
  story: null,
  placeName: null,
  countryCode: null,
  arrivedAt,
  visibility: null,
});

describe('buildDiaryDays', () => {
  it('lists every day from start to end, Day 1 first', () => {
    expect(buildDiaryDays('2026-05-30', '2026-06-02', '2026-10-01')).toEqual([
      { date: '2026-05-30', dayNumber: 1 },
      { date: '2026-05-31', dayNumber: 2 },
      { date: '2026-06-01', dayNumber: 3 },
      { date: '2026-06-02', dayNumber: 4 },
    ]);
  });

  it('runs ongoing trips until today', () => {
    expect(buildDiaryDays('2026-10-16', null, '2026-10-18').map((d) => d.date)).toEqual([
      '2026-10-16',
      '2026-10-17',
      '2026-10-18',
    ]);
  });

  it('shows just the first day for a trip that has not started', () => {
    expect(buildDiaryDays('2026-12-24', null, '2026-10-18')).toEqual([
      { date: '2026-12-24', dayNumber: 1 },
    ]);
  });

  it('crosses daylight-saving changes without skipping or repeating a day', () => {
    const dates = buildDiaryDays('2026-10-24', '2026-10-27', '2026-11-01').map((d) => d.date);
    expect(dates).toEqual(['2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27']);
  });

  it('caps very long trips', () => {
    expect(buildDiaryDays('2020-01-01', '2026-01-01', '2026-10-18')).toHaveLength(MAX_DIARY_DAYS);
  });
});

describe('initialDayIndex', () => {
  const days = buildDiaryDays('2026-10-10', '2026-10-20', '2026-10-18');

  it('prefers the requested day, then today, then Day 1', () => {
    expect(initialDayIndex(days, '2026-10-18', '2026-10-12')).toBe(2);
    expect(initialDayIndex(days, '2026-10-18')).toBe(8);
    expect(initialDayIndex(days, '2027-01-01')).toBe(0);
    expect(initialDayIndex(days, '2027-01-01', 'not-a-day')).toBe(0);
  });
});

describe('buildTimeline', () => {
  const days = buildDiaryDays('2026-05-01', '2026-05-03', '2026-10-01');
  const groups: DayGroup[] = [
    {
      date: '2026-05-01',
      dayNumber: 1,
      steps: [step('a', '2026-05-01T09:00:00'), step('b', '2026-05-01T15:00:00')],
    },
    { date: '2026-05-03', dayNumber: 3, steps: [step('c', '2026-05-03T10:00:00')] },
  ];
  const diary = new Map([
    ['2026-05-02', '  A slow rainy day.  '],
    ['2026-05-03', '   '],
  ]);

  it('shows every day, numbers steps across the trip and previews the diary', () => {
    const items = buildTimeline(days, groups, diary, true);
    expect(items.map((i) => i.key)).toEqual([
      'day-2026-05-01',
      'a',
      'b',
      'day-2026-05-02',
      'day-2026-05-03',
      'c',
    ]);
    expect(items[2]).toMatchObject({ type: 'step', number: 2, isLastOfDay: true });
    expect(items[3]).toMatchObject({ hasSteps: false, diaryPreview: 'A slow rainy day.' });
    expect(items[4]).toMatchObject({ diaryPreview: null });
    expect(items[5]).toMatchObject({ type: 'step', number: 3 });
  });

  it('stops after the last loaded day while more steps are loading', () => {
    const items = buildTimeline(days, groups.slice(0, 1), diary, false);
    expect(items.map((i) => i.key)).toEqual(['day-2026-05-01', 'a', 'b']);
    expect(buildTimeline(days, [], diary, false)).toEqual([]);
  });
});

import { groupStepsByDay, toTimelineRows } from '../grouping';
import type { Step } from '../types';

// Built from local-time Dates, so the tests pass in any time zone.
const at = (y: number, m: number, d: number, h: number, min = 0) =>
  new Date(y, m - 1, d, h, min).toISOString();

const step = (id: string, arrivedAt: string): Step => ({
  id,
  tripId: 'trip',
  tripDayId: null,
  title: null,
  story: null,
  placeName: id,
  countryCode: 'PT',
  arrivedAt,
  visibility: null,
  lat: 0,
  lng: 0,
});

describe('groupStepsByDay', () => {
  it('groups by local calendar date and numbers days from the trip start', () => {
    const groups = groupStepsByDay(
      [
        step('porto', at(2026, 5, 3, 11)),
        step('alfama', at(2026, 5, 1, 9, 30)),
        step('belem', at(2026, 5, 1, 14, 30)),
      ],
      '2026-05-01',
    );

    expect(groups.map((g) => [g.date, g.dayNumber, g.steps.map((s) => s.id)])).toEqual([
      ['2026-05-01', 1, ['alfama', 'belem']],
      // Day 2 had no steps, so the next group is Day 3, not Day 2.
      ['2026-05-03', 3, ['porto']],
    ]);
  });

  it('keeps late-night and early-morning steps on their own local days', () => {
    const groups = groupStepsByDay(
      [step('late', at(2026, 5, 1, 23, 59)), step('early', at(2026, 5, 2, 0, 1))],
      '2026-05-01',
    );
    expect(groups.map((g) => g.dayNumber)).toEqual([1, 2]);
  });

  it('sorts steps within a day by arrival time, then id', () => {
    const groups = groupStepsByDay(
      [step('b', at(2026, 5, 1, 10)), step('c', at(2026, 5, 1, 8)), step('a', at(2026, 5, 1, 10))],
      '2026-05-01',
    );
    expect(groups[0]?.steps.map((s) => s.id)).toEqual(['c', 'a', 'b']);
  });

  it('counts across month and year boundaries', () => {
    const groups = groupStepsByDay([step('nye', at(2027, 1, 1, 0, 30))], '2026-12-30');
    expect(groups[0]?.dayNumber).toBe(3);
  });

  it('returns no groups for no steps', () => {
    expect(groupStepsByDay([], '2026-05-01')).toEqual([]);
  });
});

describe('toTimelineRows', () => {
  it('puts a header before each day and numbers steps across the whole trip', () => {
    const rows = toTimelineRows(
      groupStepsByDay(
        [step('a', at(2026, 5, 1, 9)), step('b', at(2026, 5, 1, 12)), step('c', at(2026, 5, 2, 9))],
        '2026-05-01',
      ),
    );
    expect(
      rows.map((r) => (r.type === 'day' ? `Day ${r.dayNumber}` : `${r.number}:${r.step.id}`)),
    ).toEqual(['Day 1', '1:a', '2:b', 'Day 2', '3:c']);
  });
});

import { dayNumber, toISODate } from '../trips/dates';
import type { Step } from './types';

export type DayGroup = {
  date: string; // 'YYYY-MM-DD'
  dayNumber: number;
  steps: Step[];
};

/**
 * Groups steps by the local calendar date they were reached, earliest first.
 * Uses the same local date the app sends to ensure_trip_day, so groups match trip_days.
 */
export function groupStepsByDay(steps: readonly Step[], tripStart: string): DayGroup[] {
  const sorted = [...steps].sort(
    (a, b) => Date.parse(a.arrivedAt) - Date.parse(b.arrivedAt) || a.id.localeCompare(b.id),
  );
  const groups: DayGroup[] = [];
  for (const step of sorted) {
    const date = toISODate(new Date(step.arrivedAt));
    const last = groups[groups.length - 1];
    if (last?.date === date) {
      last.steps.push(step);
    } else {
      groups.push({ date, dayNumber: dayNumber(tripStart, date), steps: [step] });
    }
  }
  return groups;
}

export type TimelineRow =
  | { type: 'day'; key: string; date: string; dayNumber: number }
  | { type: 'step'; key: string; step: Step; number: number };

/** Flattens day groups into list rows: a header per day, then its steps numbered 1…n across the trip. */
export function toTimelineRows(groups: readonly DayGroup[]): TimelineRow[] {
  const rows: TimelineRow[] = [];
  let number = 0;
  for (const group of groups) {
    rows.push({
      type: 'day',
      key: `day-${group.date}`,
      date: group.date,
      dayNumber: group.dayNumber,
    });
    for (const step of group.steps) {
      number += 1;
      rows.push({ type: 'step', key: step.id, step, number });
    }
  }
  return rows;
}

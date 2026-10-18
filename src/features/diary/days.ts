import { daysBetween, parseISODate, toISODate } from '../trips/dates';
import type { DayGroup } from '../steps/grouping';
import type { Step } from '../steps/types';

/** Longest diary we build pages for; protects against bad dates making huge lists. */
export const MAX_DIARY_DAYS = 366;

export type DiaryDay = {
  date: string; // 'YYYY-MM-DD'
  dayNumber: number;
};

/**
 * Every calendar day of a trip, Day 1 first. Ongoing trips (no end date) run until today;
 * a trip that hasn't started yet shows just its first day.
 */
export function buildDiaryDays(
  startDate: string,
  endDate: string | null,
  today: string,
): DiaryDay[] {
  const lastDate = endDate ?? (daysBetween(startDate, today) > 0 ? today : startDate);
  const count = Math.min(Math.max(daysBetween(startDate, lastDate) + 1, 1), MAX_DIARY_DAYS);
  const start = parseISODate(startDate);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    return { date: toISODate(date), dayNumber: index + 1 };
  });
}

/** Opens on the requested day, else today while travelling, else Day 1. */
export function initialDayIndex(
  days: readonly DiaryDay[],
  today: string,
  requested?: string,
): number {
  const find = (date: string | undefined) => (date ? days.findIndex((d) => d.date === date) : -1);
  const requestedIndex = find(requested);
  if (requestedIndex >= 0) return requestedIndex;
  const todayIndex = find(today);
  return todayIndex >= 0 ? todayIndex : 0;
}

export type TimelineItem =
  | { type: 'day'; key: string; day: DiaryDay; hasSteps: boolean; diaryPreview: string | null }
  | { type: 'step'; key: string; step: Step; number: number; isLastOfDay: boolean };

/**
 * Day headers for every trip day with that day's steps under them.
 * While more steps are still loading (`complete` false), stops after the last loaded day
 * so empty days aren't shown before their steps arrive.
 */
export function buildTimeline(
  days: readonly DiaryDay[],
  groups: readonly DayGroup[],
  diaryByDate: ReadonlyMap<string, string>,
  complete: boolean,
): TimelineItem[] {
  const stepsByDate = new Map(groups.map((group) => [group.date, group.steps]));
  const lastLoadedDate = groups[groups.length - 1]?.date;
  const items: TimelineItem[] = [];
  let number = 0;

  for (const day of days) {
    if (!complete && (!lastLoadedDate || day.date > lastLoadedDate)) break;
    const steps = stepsByDate.get(day.date) ?? [];
    const diary = diaryByDate.get(day.date)?.trim();
    items.push({
      type: 'day',
      key: `day-${day.date}`,
      day,
      hasSteps: steps.length > 0,
      diaryPreview: diary || null,
    });
    steps.forEach((step, index) => {
      number += 1;
      items.push({
        type: 'step',
        key: step.id,
        step,
        number,
        isLastOfDay: index === steps.length - 1,
      });
    });
  }
  return items;
}

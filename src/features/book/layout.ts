import type { DiaryEntries } from '../diary/api';
import { diaryText } from '../diary/blocks';
import type { Expense } from '../expenses/types';
import { summarize } from '../expenses/totals';
import type { MediaItem } from '../media/types';
import { tripStats } from '../story/stats';
import { hasLocation, type StoryStep } from '../story/types';
import { dayNumber, toISODate } from '../trips/dates';
import type { Book, BookDay, BookOptions, BookPhoto } from './types';

// Puts a trip together as a book: one section per day with its steps, diary and photos.
// Everything comes from what the reader may see (the shared_* views and my own diary).

/** A printed book stays a sensible size to build on a phone and to share. */
export const MAX_BOOK_PHOTOS = 80;
export const PHOTOS_PER_DAY_CHOICES = [0, 2, 4, 6] as const;

export type BookInput = {
  trip: { title: string; description: string | null; start_date: string; end_date: string | null };
  steps: readonly StoryStep[];
  photos: readonly MediaItem[];
  diary: DiaryEntries | undefined;
  expenses: readonly Expense[];
  homeCurrency: string;
  today: string;
};

const localDate = (iso: string) => toISODate(new Date(iso));

const toPhoto = (item: MediaItem): BookPhoto => ({
  id: item.id,
  caption: item.caption?.trim() || null,
  landscape: (item.width ?? 4) >= (item.height ?? 3),
});

/** The day a photo belongs to: its step's day, else when it was taken. */
function photoDate(item: MediaItem, stepDates: ReadonlyMap<string, string>): string | null {
  if (item.stepId && stepDates.has(item.stepId)) return stepDates.get(item.stepId)!;
  return item.takenAt ? localDate(item.takenAt) : null;
}

/** Up to `count` photos spread across the day, so a long day isn't only its morning. */
export function pickSpread<T>(items: readonly T[], count: number): T[] {
  if (count <= 0) return [];
  if (items.length <= count) return [...items];
  if (count === 1) return [items[0]!];
  const step = (items.length - 1) / (count - 1);
  return Array.from({ length: count }, (_, i) => items[Math.round(i * step)]!);
}

export function buildBook(input: BookInput, options: BookOptions): Book {
  const { trip } = input;
  const steps = [...input.steps].sort(
    (a, b) => Date.parse(a.arrivedAt) - Date.parse(b.arrivedAt) || a.id.localeCompare(b.id),
  );
  const stepDates = new Map(steps.map((step) => [step.id, localDate(step.arrivedAt)]));

  const photosByDate = new Map<string, MediaItem[]>();
  const sortedPhotos = [...input.photos]
    .filter((item) => item.kind === 'photo' && item.objectKey)
    .sort((a, b) => (a.takenAt ?? a.createdAt).localeCompare(b.takenAt ?? b.createdAt));
  for (const item of sortedPhotos) {
    const date = photoDate(item, stepDates);
    if (!date) continue;
    photosByDate.set(date, [...(photosByDate.get(date) ?? []), item]);
  }

  const diary = options.includeDiary ? (input.diary ?? {}) : {};
  const dates = new Set<string>([...stepDates.values(), ...photosByDate.keys()]);
  for (const [date, entry] of Object.entries(diary)) if (diaryText(entry.body)) dates.add(date);

  let number = 0;
  let photoBudget = MAX_BOOK_PHOTOS;
  const allDays: BookDay[] = [...dates].sort().map((date) => {
    const daySteps = steps
      .filter((step) => stepDates.get(step.id) === date)
      .map((step) => ({
        id: step.id,
        number: (number += 1),
        title: step.title?.trim() || null,
        placeName: step.placeName,
        story: step.story?.trim() || null,
        arrivedAt: step.arrivedAt,
      }));
    const picked = pickSpread(
      photosByDate.get(date) ?? [],
      Math.min(options.photosPerDay, photoBudget),
    );
    photoBudget -= picked.length;
    return {
      date,
      dayNumber: dayNumber(trip.start_date, date),
      steps: daySteps,
      diary: diaryText(diary[date]?.body ?? '') || null,
      photos: picked.map(toPhoto),
    };
  });

  // A day that only had photos (photos left out, or past the cap) gets no empty page.
  const days = allDays.filter((day) => day.steps.length || day.diary || day.photos.length);

  // The cover: the first landscape photo, else the first photo at all.
  const coverItem = sortedPhotos.find((item) => toPhoto(item).landscape) ?? sortedPhotos[0];

  const stats = tripStats(trip, steps, input.today);
  return {
    title: trip.title,
    description: trip.description?.trim() || null,
    startDate: trip.start_date,
    endDate: trip.end_date,
    stats,
    cover: coverItem ? toPhoto(coverItem) : null,
    route: steps.filter(hasLocation).map(({ lat, lng }) => ({ lat, lng })),
    countryCodes: [...new Set(steps.map((step) => step.countryCode).filter(Boolean))] as string[],
    days,
    expenses:
      options.includeExpenses && input.expenses.length > 0
        ? summarize(
            input.expenses,
            steps.map((step) => ({
              id: step.id,
              countryCode: step.countryCode,
              arrivedAt: step.arrivedAt,
            })),
            input.homeCurrency,
            stats.days,
          )
        : null,
  };
}

/** Every photo the book prints (cover first), for loading the images. */
export function bookPhotoIds(book: Book): string[] {
  const ids = book.days.flatMap((day) => day.photos.map((photo) => photo.id));
  return [...new Set(book.cover ? [book.cover.id, ...ids] : ids)];
}

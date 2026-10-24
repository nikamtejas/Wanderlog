import { strings } from '@/lib/strings';
import type { Json } from '@/types/database';

import type { ExpenseCategory } from '../expenses/types';
import type { Step } from '../steps/types';
import { dayNumber, formatDate, toISODate } from '../trips/dates';
import type { ShareMeta, SharedExpense, SharedPhoto, SharedStep, SharedTrip } from './types';

// Pure helpers for share links: parsing share_trip's document, grouping it for the page,
// and the link preview (Open Graph) HTML. Shared by the app, the web page and the API route.

type JsonObject = { [key: string]: Json | undefined };

const isObject = (value: Json | undefined): value is JsonObject =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const str = (value: Json | undefined): string | null => (typeof value === 'string' ? value : null);
const num = (value: Json | undefined): number | null => (typeof value === 'number' ? value : null);
const list = (value: Json | undefined): JsonObject[] =>
  Array.isArray(value) ? value.filter(isObject) : [];

/** Reads share_trip's document. null when the link shows nothing (unknown, revoked, private). */
export function parseSharedTrip(value: Json): SharedTrip | null {
  if (!isObject(value) || !isObject(value.trip) || !isObject(value.owner)) return null;
  const trip = value.trip;
  const id = str(trip.id);
  const title = str(trip.title);
  const startDate = str(trip.start_date);
  if (!id || !title || !startDate) return null;

  const steps = list(value.steps).flatMap((row): SharedStep[] => {
    const stepId = str(row.id);
    const arrivedAt = str(row.arrived_at);
    if (!stepId || !arrivedAt) return [];
    const lat = num(row.lat);
    const lng = num(row.lng);
    return [
      {
        id: stepId,
        tripDayId: str(row.trip_day_id),
        title: str(row.title),
        story: str(row.story),
        arrivedAt,
        placeName: str(row.place_name),
        countryCode: str(row.country_code),
        lat: lat !== null && lng !== null ? lat : null,
        lng: lat !== null && lng !== null ? lng : null,
      },
    ];
  });

  const photos = list(value.photos).flatMap((row): SharedPhoto[] => {
    const photoId = str(row.id);
    const objectKey = str(row.object_key);
    if (!photoId || !objectKey) return [];
    return [
      {
        id: photoId,
        stepId: str(row.step_id),
        objectKey,
        width: num(row.width),
        height: num(row.height),
        caption: str(row.caption),
      },
    ];
  });

  const expenses = Array.isArray(value.expenses)
    ? list(value.expenses).flatMap((row): SharedExpense[] => {
        const expenseId = str(row.id);
        const amount = num(row.amount);
        const currency = str(row.currency);
        const homeCurrency = str(row.home_currency);
        const spentAt = str(row.spent_at);
        const category = str(row.category);
        if (!expenseId || amount === null || !currency || !homeCurrency || !spentAt || !category)
          return [];
        return [
          {
            id: expenseId,
            category: category as ExpenseCategory,
            amount,
            currency,
            amountHome: num(row.amount_home),
            homeCurrency,
            note: str(row.note),
            spentAt,
          },
        ];
      })
    : null;

  return {
    trip: {
      id,
      title,
      description: str(trip.description),
      startDate,
      endDate: str(trip.end_date),
    },
    owner: {
      username: str(value.owner.username),
      displayName: str(value.owner.display_name),
      avatarUrl: str(value.owner.avatar_url),
    },
    days: list(value.days).flatMap((row) => {
      const dayId = str(row.id);
      const n = num(row.day_number);
      const date = str(row.date);
      return dayId && n !== null && date
        ? [{ id: dayId, dayNumber: n, date, title: str(row.title) }]
        : [];
    }),
    steps,
    photos,
    expenses,
  };
}

// ── Links ───────────────────────────────────────────────────────────────

const trimSlash = (base: string) => base.replace(/\/+$/, '');

/** The link people share: previews in chat apps, then opens the page. */
export const shareLinkUrl = (base: string, token: string) =>
  `${trimSlash(base)}/s/${encodeURIComponent(token)}`;

/** The page itself (where the preview sends people). */
export const sharePagePath = (token: string) => `/share/${encodeURIComponent(token)}`;

/** A resized file in media-public (sm.jpg, md.jpg, lg.jpg). */
export function publicPhotoUrl(base: string, objectKey: string, file = 'md.jpg'): string {
  const path = objectKey.split('/').map(encodeURIComponent).join('/');
  return `${trimSlash(base)}/${path}/${file}`;
}

/** Tokens are hex from the database; anything else is never a link. */
export const isShareToken = (value: string) => /^[0-9a-f]{24}$/.test(value);

// ── The page ────────────────────────────────────────────────────────────

export type SharedDay = {
  date: string;
  dayNumber: number;
  title: string | null;
  steps: (SharedStep & { photos: SharedPhoto[] })[];
};

/** Steps by the local day they were reached, each with its photos, earliest first. */
export function groupSharedTrip(doc: SharedTrip): SharedDay[] {
  const photosByStep = new Map<string, SharedPhoto[]>();
  for (const photo of doc.photos) {
    if (!photo.stepId) continue;
    photosByStep.set(photo.stepId, [...(photosByStep.get(photo.stepId) ?? []), photo]);
  }
  const titles = new Map(doc.days.map((day) => [day.date, day.title]));
  const sorted = [...doc.steps].sort(
    (a, b) => Date.parse(a.arrivedAt) - Date.parse(b.arrivedAt) || a.id.localeCompare(b.id),
  );
  const days: SharedDay[] = [];
  for (const step of sorted) {
    const date = toISODate(new Date(step.arrivedAt));
    let day = days.at(-1);
    if (day?.date !== date) {
      day = {
        date,
        dayNumber: dayNumber(doc.trip.startDate, date),
        title: titles.get(date) ?? null,
        steps: [],
      };
      days.push(day);
    }
    day.steps.push({ ...step, photos: photosByStep.get(step.id) ?? [] });
  }
  return days;
}

/** Steps that have a place on the map, in the shape the map builders take. */
export function mappableSteps(doc: SharedTrip): Step[] {
  return doc.steps.flatMap((step) =>
    step.lat !== null && step.lng !== null
      ? [
          {
            id: step.id,
            tripId: doc.trip.id,
            tripDayId: step.tripDayId,
            title: step.title,
            story: step.story,
            placeName: step.placeName,
            countryCode: step.countryCode,
            arrivedAt: step.arrivedAt,
            visibility: null,
            lat: step.lat,
            lng: step.lng,
          },
        ]
      : [],
  );
}

export type ShareStats = { days: number; steps: number; countries: number; photos: number };

export function shareStats(doc: SharedTrip): ShareStats {
  const countries = new Set(doc.steps.flatMap((s) => (s.countryCode ? [s.countryCode] : [])));
  const dates = new Set(doc.steps.map((s) => toISODate(new Date(s.arrivedAt))));
  return {
    days: dates.size,
    steps: doc.steps.length,
    countries: countries.size,
    photos: doc.photos.length,
  };
}

/** Total spent per home currency (a group trip can mix them), largest first. */
export function expenseTotals(expenses: readonly SharedExpense[]): [string, number][] {
  const totals = new Map<string, number>();
  for (const e of expenses) {
    const value = e.amountHome ?? (e.currency === e.homeCurrency ? e.amount : null);
    if (value === null) continue;
    totals.set(e.homeCurrency, (totals.get(e.homeCurrency) ?? 0) + value);
  }
  return [...totals.entries()]
    .map(([currency, total]): [string, number] => [currency, Math.round(total * 100) / 100])
    .sort((a, b) => b[1] - a[1]);
}

export function ownerName(owner: SharedTrip['owner']): string {
  return owner.displayName?.trim() || owner.username || strings.social.traveller;
}

/** The first photo, used as the hero and the preview image. */
export const coverPhoto = (doc: SharedTrip): SharedPhoto | null => doc.photos[0] ?? null;

// ── Link preview ────────────────────────────────────────────────────────

const DESCRIPTION_MAX = 160;

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}

/** Title, description and image for WhatsApp, Instagram, iMessage and friends. */
export function shareMeta(
  doc: SharedTrip | null,
  pageUrl: string,
  photoBase: string | undefined,
): ShareMeta {
  const s = strings.share;
  if (!doc)
    return { title: s.unavailableTitle, description: s.metaFallback, imageUrl: null, url: pageUrl };
  const stats = shareStats(doc);
  const dates = strings.trips.dateRange(
    formatDate(doc.trip.startDate),
    doc.trip.endDate ? formatDate(doc.trip.endDate) : null,
  );
  const summary = s.metaSummary(ownerName(doc.owner), dates, stats.steps, stats.countries);
  const cover = coverPhoto(doc);
  return {
    title: s.metaTitle(doc.trip.title),
    description: clip(
      doc.trip.description ? `${summary} ${doc.trip.description}` : summary,
      DESCRIPTION_MAX,
    ),
    imageUrl: cover && photoBase ? publicPhotoUrl(photoBase, cover.objectKey, 'lg.jpg') : null,
    url: pageUrl,
  };
}

const htmlEscapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => htmlEscapes[c]!);

/**
 * A tiny page for link crawlers (they don't run JavaScript): Open Graph and Twitter tags, then
 * an instant redirect to the real page for people.
 */
export function renderPreviewHtml(meta: ShareMeta): string {
  const e = escapeHtml;
  const image = meta.imageUrl
    ? `<meta property="og:image" content="${e(meta.imageUrl)}">
<meta name="twitter:image" content="${e(meta.imageUrl)}">`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(meta.title)}</title>
<meta name="description" content="${e(meta.description)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Wanderlog">
<meta property="og:title" content="${e(meta.title)}">
<meta property="og:description" content="${e(meta.description)}">
<meta property="og:url" content="${e(meta.url)}">
${image}
<meta name="twitter:card" content="${meta.imageUrl ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${e(meta.title)}">
<meta name="twitter:description" content="${e(meta.description)}">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${e(meta.url)}">
<link rel="canonical" href="${e(meta.url)}">
</head>
<body>
<p><a href="${e(meta.url)}">${e(meta.title)}</a></p>
</body>
</html>`;
}

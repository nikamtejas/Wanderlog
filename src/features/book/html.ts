import { palette } from '@/components/ui';
import { strings } from '@/lib/strings';

import { categoryInfo } from '../expenses/categories';
import { formatMoney } from '../expenses/money';
import { UNKNOWN_COUNTRY } from '../expenses/totals';
import { isCountryCode } from '../onboarding/countries';
import { formatKm } from '../story/stats';
import { formatDate, formatDay, formatTime } from '../trips/dates';
import type { Book, BookDay, BookPhoto } from './types';

// The book as one HTML document that expo-print turns into an A4 PDF: cover, route, a section
// per day, the optional expense summary and an end page. Same palette and fonts as the app
// (Fraunces headings, Inter body; Georgia and the system sans when offline).

const b = strings.book;
const p = b.pages;
const colors = palette.light;

/** Text into HTML: escaped, blank lines become paragraphs, single newlines line breaks. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function paragraphs(text: string): string {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((block) => `<p>${escapeHtml(block.trim()).replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

const countryName = (code: string) =>
  code === UNKNOWN_COUNTRY
    ? p.unknownCountry
    : isCountryCode(code)
      ? strings.countries[code]
      : code;

/** "May 1 – May 12, 2026", or "Since May 1, 2026 · ongoing". */
export function bookDates(start: string, end: string | null): string {
  if (!end) return `${formatDate(start)} · ${p.ongoing}`;
  return start === end ? formatDate(start) : `${formatDate(start)} – ${formatDate(end)}`;
}

function statsLine(book: Book): string {
  const s = book.stats;
  const t = p.stats;
  return [
    t.days(s.days),
    s.countries ? t.countries(s.countries) : null,
    s.km ? t.km(formatKm(s.km)) : null,
    t.places(s.places),
  ]
    .filter(Boolean)
    .join(' · ');
}

type Images = Readonly<Record<string, string>>;

function photo(item: BookPhoto, images: Images, wide: boolean): string {
  const src = images[item.id];
  if (!src) return '';
  return `<figure class="${wide ? 'wide' : ''}"><img src="${src}" alt=""/>${
    item.caption ? `<figcaption>${escapeHtml(item.caption)}</figcaption>` : ''
  }</figure>`;
}

function daySection(day: BookDay, images: Images): string {
  const printable = day.photos.filter((item) => images[item.id]);
  // An odd number of photos: the first one spans the page.
  const grid = printable.map((item, i) =>
    photo(item, images, printable.length % 2 === 1 && i === 0),
  );
  const steps = day.steps
    .map(
      (step) => `<article class="step">
        <div class="step-head"><span class="num">${step.number}</span>
          <div><h3>${escapeHtml(step.title ?? step.placeName ?? '')}</h3>
          <div class="meta">${escapeHtml(
            [formatTime(new Date(step.arrivedAt)), step.title ? step.placeName : null]
              .filter(Boolean)
              .join(' · '),
          )}</div></div></div>
        ${step.story ? `<div class="story">${paragraphs(step.story)}</div>` : ''}
      </article>`,
    )
    .join('');

  return `<section class="day">
    <header><div class="eyebrow">${escapeHtml(p.day(day.dayNumber))}</div>
      <h2>${escapeHtml(formatDay(day.date))}</h2></header>
    ${steps}
    ${day.diary ? `<div class="diary"><div class="eyebrow">${escapeHtml(p.diary)}</div>${paragraphs(day.diary)}</div>` : ''}
    ${grid.length ? `<div class="photos">${grid.join('')}</div>` : ''}
  </section>`;
}

function expenseSection(book: Book): string {
  const e = book.expenses;
  if (!e || e.total <= 0) return '';
  const money = (n: number) => escapeHtml(formatMoney(n, e.homeCurrency));
  const rows = (items: { label: string; total: number }[]) =>
    items
      .map(
        (item) =>
          `<tr><td>${escapeHtml(item.label)}</td><td class="amount">${money(item.total)}</td></tr>`,
      )
      .join('');

  return `<section class="expenses">
    <header><h2>${escapeHtml(p.expenses)}</h2></header>
    <div class="totals">
      <div><div class="eyebrow">${escapeHtml(p.total)}</div><div class="big">${money(e.total)}</div></div>
      <div><div class="eyebrow">${escapeHtml(p.perDay)}</div><div class="big">${money(e.averagePerDay)}</div></div>
    </div>
    <h3>${escapeHtml(p.byCategory)}</h3>
    <table>${rows(e.perCategory.map((c) => ({ label: categoryInfo(c.key).label, total: c.total })))}</table>
    ${
      e.perCountry.length > 1
        ? `<h3>${escapeHtml(p.byCountry)}</h3><table>${rows(
            e.perCountry.map((c) => ({ label: countryName(c.key), total: c.total })),
          )}</table>`
        : ''
    }
    ${e.unconvertedCount ? `<p class="note">${escapeHtml(p.unconverted(e.unconvertedCount))}</p>` : ''}
  </section>`;
}

const styles = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { background: ${colors.canvas}; color: ${colors.ink};
  font-family: 'Inter', -apple-system, 'Helvetica Neue', Arial, sans-serif; font-size: 11pt; line-height: 1.55;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1, h2, h3 { font-family: 'Fraunces', Georgia, 'Times New Roman', serif; font-weight: 600; margin: 0; }
p { margin: 0 0 0.7em; }
section { padding: 22mm 20mm; page-break-before: always; break-before: page; }
.eyebrow { color: ${colors.accent}; font-size: 8.5pt; letter-spacing: 0.12em; text-transform: uppercase; font-weight: 600; }
.cover { height: 297mm; padding: 0; position: relative; page-break-before: avoid; break-before: avoid;
  background: ${colors.accent}; overflow: hidden; }
.cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.cover .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(18,23,20,0) 40%, rgba(18,23,20,0.75) 100%); }
.cover .text { position: absolute; left: 20mm; right: 20mm; bottom: 26mm; color: #FFFFFF; }
.cover h1 { font-size: 40pt; line-height: 1.1; margin-bottom: 4mm; }
.cover .dates { font-size: 12pt; opacity: 0.92; }
.cover .stats { font-size: 10pt; opacity: 0.8; margin-top: 2mm; }
.route h2, .expenses h2 { font-size: 24pt; margin-bottom: 6mm; }
.route .map { border-radius: 4mm; overflow: hidden; border: 0.3mm solid ${colors.line}; }
.route .map svg { display: block; width: 100%; height: auto; }
.route .intro { margin-top: 6mm; color: ${colors.inkMuted}; }
.day header { margin-bottom: 6mm; border-bottom: 0.3mm solid ${colors.line}; padding-bottom: 4mm; }
.day h2 { font-size: 22pt; }
.step { margin: 0 0 6mm; page-break-inside: avoid; break-inside: avoid; }
.step-head { display: flex; gap: 3mm; align-items: flex-start; }
.num { flex: none; width: 7mm; height: 7mm; border-radius: 50%; background: ${colors.accentSoft}; color: ${colors.accent};
  font-size: 8.5pt; font-weight: 600; display: flex; align-items: center; justify-content: center; margin-top: 0.5mm; }
.step h3 { font-size: 13pt; }
.meta { color: ${colors.inkMuted}; font-size: 9pt; }
.story { margin: 2.5mm 0 0 10mm; }
.diary { background: ${colors.surfaceMuted}; border-radius: 3mm; padding: 5mm 6mm; margin: 2mm 0 6mm;
  font-family: 'Fraunces', Georgia, serif; font-size: 11.5pt; page-break-inside: avoid; break-inside: avoid; }
.diary .eyebrow { font-family: 'Inter', sans-serif; margin-bottom: 2mm; }
.photos { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; }
figure { margin: 0; page-break-inside: avoid; break-inside: avoid; }
figure.wide { grid-column: 1 / -1; }
figure img { width: 100%; height: 62mm; object-fit: cover; border-radius: 2.5mm; display: block; }
figure.wide img { height: 95mm; }
figcaption { color: ${colors.inkMuted}; font-size: 8.5pt; margin-top: 1.5mm; }
.totals { display: flex; gap: 12mm; margin-bottom: 8mm; }
.big { font-family: 'Fraunces', Georgia, serif; font-size: 20pt; }
.expenses h3 { font-size: 13pt; margin: 6mm 0 2mm; }
table { width: 100%; border-collapse: collapse; }
td { padding: 2mm 0; border-bottom: 0.3mm solid ${colors.line}; }
td.amount { text-align: right; font-variant-numeric: tabular-nums; }
.note { color: ${colors.inkMuted}; font-size: 9pt; margin-top: 4mm; }
.end { height: 297mm; display: flex; align-items: center; justify-content: center; color: ${colors.inkMuted};
  font-family: 'Fraunces', Georgia, serif; font-size: 12pt; }
`;

/**
 * The whole book. `images`: photo id → data URI (photos that didn't load are left out).
 * `mapSvg`: the route map, or null to skip that page.
 */
export function bookHtml(book: Book, images: Images, mapSvg: string | null): string {
  const cover = book.cover && images[book.cover.id];
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${escapeHtml(book.title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:wght@400;600&family=Inter:wght@400;600&display=swap" rel="stylesheet"/>
<style>${styles}</style></head><body>
<section class="cover">
  ${cover ? `<img src="${cover}" alt=""/><div class="shade"></div>` : ''}
  <div class="text"><h1>${escapeHtml(book.title)}</h1>
    <div class="dates">${escapeHtml(bookDates(book.startDate, book.endDate))}</div>
    <div class="stats">${escapeHtml(statsLine(book))}</div></div>
</section>
${
  mapSvg
    ? `<section class="route"><h2>${escapeHtml(p.theRoute)}</h2><div class="map">${mapSvg}</div>
  ${book.description ? `<div class="intro">${paragraphs(book.description)}</div>` : ''}</section>`
    : book.description
      ? `<section class="route"><div class="intro">${paragraphs(book.description)}</div></section>`
      : ''
}
${book.days.map((day) => daySection(day, images)).join('')}
${expenseSection(book)}
<section class="end">${escapeHtml(p.madeWith)}</section>
</body></html>`;
}

/** "Lisbon to Porto" → "lisbon-to-porto.pdf" */
export function bookFileName(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'travel-book'}.pdf`;
}

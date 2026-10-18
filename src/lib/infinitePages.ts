import type { InfiniteData } from '@tanstack/react-query';

/** Cached pages of an infinite list, as TanStack Query stores them. */
export type Pages<T> = InfiniteData<T[], number>;

type WithId = { id: string };

/** Adds an item to the top of the first page (optimistic create). */
export function prependToPages<T>(data: Pages<T> | undefined, item: T): Pages<T> | undefined {
  if (!data) return data;
  const [first = [], ...rest] = data.pages;
  return { ...data, pages: [[item, ...first], ...rest] };
}

/** Adds an item to the end of the last loaded page (optimistic create). */
export function appendToPages<T>(data: Pages<T> | undefined, item: T): Pages<T> | undefined {
  if (!data) return data;
  if (data.pages.length === 0) return { ...data, pages: [[item]], pageParams: [0] };
  const pages = data.pages.slice();
  const lastIndex = pages.length - 1;
  pages[lastIndex] = [...(pages[lastIndex] ?? []), item];
  return { ...data, pages };
}

export function updateInPages<T extends WithId>(
  data: Pages<T> | undefined,
  id: string,
  patch: Partial<T>,
): Pages<T> | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) =>
      page.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    ),
  };
}

export function removeFromPages<T extends WithId>(
  data: Pages<T> | undefined,
  id: string,
): Pages<T> | undefined {
  if (!data) return data;
  return { ...data, pages: data.pages.map((page) => page.filter((item) => item.id !== id)) };
}

export function findInPages<T extends WithId>(
  data: Pages<T> | undefined,
  id: string,
): T | undefined {
  for (const page of data?.pages ?? []) {
    const match = page.find((item) => item.id === id);
    if (match) return match;
  }
  return undefined;
}

/** Ids for optimistic rows; the real id replaces it when the server responds. */
let tempCounter = 0;
export function tempId(): string {
  tempCounter += 1;
  return `temp-${Date.now()}-${tempCounter}`;
}

export const isTempId = (id: string) => id.startsWith('temp-');

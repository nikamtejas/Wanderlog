import {
  appendToPages,
  findInPages,
  isTempId,
  prependToPages,
  removeFromPages,
  tempId,
  updateInPages,
  type Pages,
} from '../infinitePages';

type Item = { id: string; name: string };
const pages = (...lists: Item[][]): Pages<Item> => ({
  pages: lists,
  pageParams: lists.map((_, i) => i),
});
const a = { id: 'a', name: 'A' };
const b = { id: 'b', name: 'B' };
const c = { id: 'c', name: 'C' };

describe('infinite page helpers', () => {
  it('prepends to the first page and appends to the last', () => {
    expect(prependToPages(pages([a], [b]), c)?.pages).toEqual([[c, a], [b]]);
    expect(appendToPages(pages([a], [b]), c)?.pages).toEqual([[a], [b, c]]);
    expect(appendToPages(pages(), c)?.pages).toEqual([[c]]);
  });

  it('updates, finds and removes by id across pages', () => {
    const data = pages([a], [b]);
    expect(updateInPages(data, 'b', { name: 'Bee' })?.pages[1]).toEqual([{ id: 'b', name: 'Bee' }]);
    expect(findInPages(data, 'b')).toBe(b);
    expect(removeFromPages(data, 'a')?.pages).toEqual([[], [b]]);
  });

  it('leaves an uncached list alone', () => {
    expect(prependToPages(undefined, a)).toBeUndefined();
    expect(updateInPages<Item>(undefined, 'a', {})).toBeUndefined();
  });

  it('makes unique temporary ids', () => {
    const first = tempId();
    expect(isTempId(first)).toBe(true);
    expect(tempId()).not.toBe(first);
    expect(isTempId('7a1b0000-0000-4000-8000-000000000001')).toBe(false);
  });
});

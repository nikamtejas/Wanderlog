import { decideEdit, isNetworkError } from '../sync';

jest.mock('../db', () => ({ readValue: jest.fn(), writeValue: jest.fn() }));

describe('decideEdit (newest edit wins)', () => {
  const base = '2026-05-02T09:00:00.000000+00:00';
  // Postgres sends microseconds; the phone sends milliseconds.
  const edit = { editedAt: '2026-05-02T10:00:00.000Z', baseUpdatedAt: base };

  it('applies when nobody changed the item since it was opened', () => {
    expect(decideEdit('2026-05-02T09:00:00+00:00', edit, null)).toBe('apply');
  });

  it('applies a second offline edit after this phone’s own first one synced', () => {
    // Both edits were made at 10:00 and 10:05 offline; the first synced at 18:00.
    const synced = '2026-05-02T18:00:00.123456+00:00';
    const second = { editedAt: '2026-05-02T10:05:00.000Z', baseUpdatedAt: base };
    expect(decideEdit(synced, second, synced)).toBe('apply');
  });

  it('keeps the other device’s change when it was made after this edit', () => {
    expect(decideEdit('2026-05-02T12:00:00+00:00', edit, null)).toBe('newer');
  });

  it('applies this edit when the other device’s change was older', () => {
    expect(decideEdit('2026-05-02T09:30:00+00:00', edit, null)).toBe('apply');
  });

  it('drops the edit when the item was deleted (deletes win)', () => {
    expect(decideEdit(null, edit, null)).toBe('deleted');
  });

  it('decides on time alone for items that were never on the server when edited', () => {
    const offlineCreated = { editedAt: '2026-05-02T10:00:00.000Z', baseUpdatedAt: null };
    expect(decideEdit('2026-05-02T11:00:00+00:00', offlineCreated, null)).toBe('newer');
    expect(
      decideEdit('2026-05-02T11:00:00+00:00', offlineCreated, '2026-05-02T11:00:00+00:00'),
    ).toBe('apply');
  });
});

describe('isNetworkError', () => {
  it('recognises lost connections', () => {
    expect(isNetworkError(new TypeError('Network request failed'))).toBe(true);
    expect(isNetworkError({ message: 'TypeError: Failed to fetch', code: '' })).toBe(true);
    expect(isNetworkError({ message: 'Load failed' })).toBe(true);
  });

  it('does not retry real server answers', () => {
    expect(isNetworkError({ message: 'new row violates row-level security', code: '42501' })).toBe(
      false,
    );
    expect(isNetworkError(null)).toBe(false);
  });
});

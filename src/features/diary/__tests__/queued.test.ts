import type { Mutation } from '@tanstack/react-query';

import { isSuperseded, type SaveDiaryVars } from '../queued';

const save = (id: string, editedAt: string): SaveDiaryVars => ({
  id,
  tripId: 'trip',
  date: '2026-05-02',
  body: `text at ${editedAt}`,
  editedAt,
  baseUpdatedAt: null,
});

const queued = (
  vars: SaveDiaryVars,
  status: 'pending' | 'success' = 'pending',
  key: readonly string[] = ['diary', 'save'],
) => ({ state: { status, variables: vars }, options: { mutationKey: key } }) as unknown as Mutation;

describe('isSuperseded (diary autosave)', () => {
  const first = save('diary:trip:2026-05-02', '2026-05-02T10:00:00.000Z');
  const second = save('diary:trip:2026-05-02', '2026-05-02T10:00:05.000Z');

  it('skips an older save when a newer one for the same day is still queued', () => {
    expect(isSuperseded([queued(first), queued(second)], first)).toBe(true);
  });

  it('runs the newest save', () => {
    expect(isSuperseded([queued(first), queued(second)], second)).toBe(false);
  });

  it('ignores other days, finished saves and other kinds of writes', () => {
    const otherDay = save('diary:trip:2026-05-03', '2026-05-02T10:00:05.000Z');
    expect(isSuperseded([queued(otherDay)], first)).toBe(false);
    expect(isSuperseded([queued(second, 'success')], first)).toBe(false);
    expect(isSuperseded([queued(second, 'pending', ['steps', 'update'])], first)).toBe(false);
  });
});

import { dayRange, toVlog } from '../logic';

describe('dayRange', () => {
  it('covers the local calendar day', () => {
    const { from, to } = dayRange('2026-05-02');
    expect(new Date(from)).toEqual(new Date(2026, 4, 2));
    expect(new Date(to)).toEqual(new Date(2026, 4, 3));
  });
});

describe('toVlog', () => {
  it('reads a shared_media row as a video', () => {
    const vlog = toVlog({
      id: 'v1',
      trip_id: 't1',
      step_id: null,
      trip_day_id: 'd1',
      owner_id: 'o',
      kind: 'video',
      bucket: 'private',
      object_key: null,
      mime_type: null,
      width: null,
      height: null,
      duration_s: null,
      taken_at: null,
      caption: null,
      external_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      visibility: 'public',
      created_at: '2026-05-02T10:00:00Z',
    });
    expect(vlog).toMatchObject({
      id: 'v1',
      kind: 'video',
      stepId: null,
      externalUrl: expect.stringContaining('youtube'),
    });
  });
});

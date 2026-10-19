import { strings } from '@/lib/strings';

import { followState, personName, searchPattern, toPerson } from '../people';

describe('followState', () => {
  it('maps my follow row to what the button shows', () => {
    expect(followState(undefined, false)).toBe('none');
    expect(followState(null, false)).toBe('none');
    expect(followState('pending', false)).toBe('requested');
    expect(followState('accepted', false)).toBe('following');
  });

  it('never offers to follow yourself', () => {
    expect(followState('accepted', true)).toBe('self');
    expect(followState(null, true)).toBe('self');
  });
});

describe('personName', () => {
  it('prefers the display name, then the username', () => {
    expect(personName({ displayName: 'Ana López', username: 'ana' })).toBe('Ana López');
    expect(personName({ displayName: '  ', username: 'ana' })).toBe('ana');
    expect(personName({ displayName: null, username: null })).toBe(strings.social.traveller);
  });
});

describe('searchPattern', () => {
  it('builds a contains pattern and drops a leading @', () => {
    expect(searchPattern('  @ana ')).toBe('%ana%');
    expect(searchPattern('Ana López')).toBe('%Ana López%');
  });

  it('strips characters that could break the PostgREST filter or act as wildcards', () => {
    expect(searchPattern('ana),id.eq.(x')).toBe('%ana id.eq. x%');
    expect(searchPattern('100%_real')).toBe('%100 real%');
    expect(searchPattern('"quoted"')).toBe('%quoted%');
  });

  it('needs at least two characters', () => {
    expect(searchPattern('a')).toBeNull();
    expect(searchPattern('  %% ')).toBeNull();
  });
});

describe('toPerson', () => {
  it('maps profile columns', () => {
    expect(
      toPerson({
        id: 'u1',
        username: 'ana',
        display_name: 'Ana',
        avatar_url: null,
        is_private: true,
      }),
    ).toEqual({ id: 'u1', username: 'ana', displayName: 'Ana', avatarUrl: null, isPrivate: true });
  });
});

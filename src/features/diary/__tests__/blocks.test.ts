import {
  diaryPhotoIds,
  diaryText,
  insertPhoto,
  parseDiary,
  photoMarker,
  removePhoto,
  serializeDiary,
  setBlockText,
} from '../blocks';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

const shape = (body: string) =>
  parseDiary(body).map((block) => (block.type === 'photo' ? `[${block.mediaId}]` : block.text));

describe('parseDiary / serializeDiary', () => {
  it('reads plain text as one block', () => {
    expect(shape('Day one.\n\nSecond paragraph.')).toEqual(['Day one.\n\nSecond paragraph.']);
    expect(shape('')).toEqual(['']);
  });

  it('splits around photos and keeps a text block on every side', () => {
    const body = `Morning\n${photoMarker(A)}\n${photoMarker(B)}\nEvening`;
    expect(shape(body)).toEqual(['Morning', `[${A}]`, '', `[${B}]`, 'Evening']);
    expect(shape(photoMarker(A))).toEqual(['', `[${A}]`, '']);
  });

  it('round-trips without changing the text', () => {
    const bodies = [
      'Just words',
      `Before\n${photoMarker(A)}\nAfter`,
      `${photoMarker(A)}\n${photoMarker(B)}`,
      'Line\n\n\nwith gaps\n',
    ];
    for (const body of bodies) expect(serializeDiary(parseDiary(body))).toBe(body);
  });

  it('drops blank lines next to photos, and is stable after that', () => {
    const once = serializeDiary(parseDiary(`\n${photoMarker(A)}\n\n${photoMarker(B)}\n`));
    expect(once).toBe(`${photoMarker(A)}\n${photoMarker(B)}`);
    expect(serializeDiary(parseDiary(once))).toBe(once);
  });

  it('ignores markers that are not on their own line or not a uuid', () => {
    expect(shape(`see ${photoMarker(A)} here`)).toEqual([`see ${photoMarker(A)} here`]);
    expect(shape('[[photo:nope]]')).toEqual(['[[photo:nope]]']);
  });

  it('keeps text keys stable while typing', () => {
    const blocks = parseDiary(`One\n${photoMarker(A)}\nTwo`);
    const typed = setBlockText(blocks, 2, 'Two and more');
    expect(typed.map((block) => block.key)).toEqual(blocks.map((block) => block.key));
    expect(serializeDiary(typed)).toBe(`One\n${photoMarker(A)}\nTwo and more`);
  });
});

describe('insertPhoto', () => {
  it('splits the paragraph at the cursor', () => {
    const blocks = insertPhoto(
      parseDiary('We walked.\nThen we ate.'),
      { blockIndex: 0, offset: 11 },
      A,
    );
    expect(shape(serializeDiary(blocks))).toEqual(['We walked.', `[${A}]`, 'Then we ate.']);
  });

  it('adds at the end and at the start', () => {
    expect(
      shape(serializeDiary(insertPhoto(parseDiary('Hi'), { blockIndex: 0, offset: 2 }, A))),
    ).toEqual(['Hi', `[${A}]`, '']);
    expect(
      shape(serializeDiary(insertPhoto(parseDiary('Hi'), { blockIndex: 0, offset: 0 }, A))),
    ).toEqual(['', `[${A}]`, 'Hi']);
  });

  it('falls back to the end when the cursor is not in a text block', () => {
    const blocks = insertPhoto(
      parseDiary(`x\n${photoMarker(A)}\ny`),
      { blockIndex: 1, offset: 0 },
      B,
    );
    expect(diaryPhotoIds(serializeDiary(blocks))).toEqual([A, B]);
  });
});

describe('removePhoto', () => {
  it('joins the text on both sides', () => {
    const blocks = removePhoto(parseDiary(`Before\n${photoMarker(A)}\nAfter`), A);
    expect(shape(serializeDiary(blocks))).toEqual(['Before\n\nAfter']);
  });

  it('keeps other photos and ignores unknown ids', () => {
    const body = `${photoMarker(A)}\nmid\n${photoMarker(B)}`;
    expect(diaryPhotoIds(serializeDiary(removePhoto(parseDiary(body), A)))).toEqual([B]);
    expect(serializeDiary(removePhoto(parseDiary(body), 'missing'))).toBe(body);
  });
});

describe('diaryText', () => {
  it('drops photo markers for previews, the book and the AI', () => {
    expect(diaryText(`Morning\n${photoMarker(A)}\nEvening`)).toBe('Morning\n\nEvening');
    expect(diaryText(`${photoMarker(A)}\n`)).toBe('');
  });
});

// A diary entry is plain text where a line `[[photo:<media id>]]` places a photo between
// paragraphs. Keeping it one string means autosave, offline queueing and conflict checks
// work exactly as for text, and older app versions just show the marker line.

export type DiaryBlock =
  { type: 'text'; key: string; text: string } | { type: 'photo'; key: string; mediaId: string };

const PHOTO_LINE = /^\[\[photo:([0-9a-f-]{36})\]\]$/i;
const PHOTO_ANYWHERE = /\n?\[\[photo:[0-9a-f-]{36}\]\]\n?/gi;

export const photoMarker = (mediaId: string) => `[[photo:${mediaId}]]`;

/**
 * Text and photos in order. There is always a text block first, last and between two
 * photos, so there is somewhere to type around every photo. Keys are stable per position
 * (photos key by id), so typing never remounts an input.
 */
export function parseDiary(body: string): DiaryBlock[] {
  const blocks: DiaryBlock[] = [];
  let lines: string[] = [];
  const pushText = () => {
    blocks.push({ type: 'text', key: `text-${blocks.length}`, text: lines.join('\n') });
    lines = [];
  };
  for (const line of body.split('\n')) {
    const match = PHOTO_LINE.exec(line.trim());
    if (match?.[1]) {
      pushText();
      blocks.push({ type: 'photo', key: `photo-${match[1]}`, mediaId: match[1].toLowerCase() });
    } else {
      lines.push(line);
    }
  }
  pushText();
  return blocks;
}

/**
 * The entry as saved: each photo on its own line between the texts around it. Empty text
 * blocks add no line, so a blank line right next to a photo is not kept.
 */
export function serializeDiary(blocks: readonly DiaryBlock[]): string {
  return blocks
    .flatMap((block) =>
      block.type === 'photo' ? [photoMarker(block.mediaId)] : block.text ? [block.text] : [],
    )
    .join('\n');
}

/** Puts a photo at the cursor: the text block splits there, and the photo goes in between. */
export function insertPhoto(
  blocks: readonly DiaryBlock[],
  at: { blockIndex: number; offset: number },
  mediaId: string,
): DiaryBlock[] {
  const target = blocks[at.blockIndex];
  if (!target || target.type !== 'text') {
    const last = blocks.length - 1;
    const end = blocks[last];
    return insertPhoto(
      blocks,
      { blockIndex: last, offset: end?.type === 'text' ? end.text.length : 0 },
      mediaId,
    );
  }
  const offset = Math.max(0, Math.min(at.offset, target.text.length));
  // Drop the line break at the split, since the photo marker sits on its own line anyway.
  const before = target.text.slice(0, offset).replace(/\n$/, '');
  const after = target.text.slice(offset).replace(/^\n/, '');
  return parseDiary(
    serializeDiary([
      ...blocks.slice(0, at.blockIndex),
      { type: 'text', key: '', text: before },
      { type: 'photo', key: '', mediaId },
      { type: 'text', key: '', text: after },
      ...blocks.slice(at.blockIndex + 1),
    ]),
  );
}

/** Takes a photo out and joins the texts on both sides back into one paragraph flow. */
export function removePhoto(blocks: readonly DiaryBlock[], mediaId: string): DiaryBlock[] {
  const index = blocks.findIndex((block) => block.type === 'photo' && block.mediaId === mediaId);
  if (index < 0) return [...blocks];
  const before = blocks[index - 1];
  const after = blocks[index + 1];
  const joined = [before, after]
    .map((block) => (block?.type === 'text' ? block.text : ''))
    .filter((text) => text.length > 0)
    .join('\n\n');
  return parseDiary(
    serializeDiary([
      ...blocks.slice(0, Math.max(0, index - 1)),
      { type: 'text', key: '', text: joined },
      ...blocks.slice(index + 2),
    ]),
  );
}

/** Replaces one text block's text (what typing does). */
export function setBlockText(
  blocks: readonly DiaryBlock[],
  blockIndex: number,
  text: string,
): DiaryBlock[] {
  return blocks.map((block, index) =>
    index === blockIndex && block.type === 'text' ? { ...block, text } : block,
  );
}

/** Photo ids in the entry, in reading order. */
export const diaryPhotoIds = (body: string): string[] =>
  parseDiary(body).flatMap((block) => (block.type === 'photo' ? [block.mediaId] : []));

/** The words only, for previews, the travel book and the AI writer. */
export function diaryText(body: string): string {
  return body
    .replace(PHOTO_ANYWHERE, '\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

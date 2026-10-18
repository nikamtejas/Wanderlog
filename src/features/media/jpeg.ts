/**
 * Removes metadata segments from a JPEG without re-encoding it: APP1 (Exif, incl. GPS, and XMP),
 * APP13 (IPTC/Photoshop) and comments. Everything that draws the image stays byte for byte.
 *
 * Re-encoding with expo-image-manipulator already drops EXIF; this is the guarantee before
 * anything goes to media-public (CLAUDE.md rule 4), and it is what the tests check.
 */

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP1 = 0xe1; // Exif (with the GPS IFD) and XMP
const APP13 = 0xed; // IPTC / Photoshop, can hold location fields
const COM = 0xfe;

const DROPPED = new Set([APP1, APP13, COM]);

/** Markers without a length field. */
const standalone = (marker: number) => marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === SOI;
}

export function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (!isJpeg(bytes)) throw new Error('Not a JPEG');

  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error(`Bad JPEG marker at byte ${offset}`);
    // Any number of 0xFF fill bytes may come before a marker.
    let markerAt = offset;
    while (bytes[markerAt + 1] === 0xff) markerAt += 1;
    const marker = bytes[markerAt + 1];
    if (marker === undefined) throw new Error('Truncated JPEG');

    if (marker === EOI) {
      kept.push(bytes.subarray(markerAt, markerAt + 2));
      break;
    }
    if (standalone(marker)) {
      kept.push(bytes.subarray(markerAt, markerAt + 2));
      offset = markerAt + 2;
      continue;
    }

    const lengthHi = bytes[markerAt + 2];
    const lengthLo = bytes[markerAt + 3];
    if (lengthHi === undefined || lengthLo === undefined) throw new Error('Truncated JPEG');
    // The length counts its own two bytes, not the marker.
    const end = markerAt + 2 + ((lengthHi << 8) | lengthLo);
    if (end > bytes.length) throw new Error('Truncated JPEG');

    if (marker === SOS) {
      // Image data follows until EOI; it has no metadata, so keep the rest as is.
      kept.push(bytes.subarray(markerAt));
      break;
    }
    if (!DROPPED.has(marker)) kept.push(bytes.subarray(markerAt, end));
    offset = end;
  }

  const out = new Uint8Array(kept.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of kept) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** True when the JPEG has an Exif or XMP segment before its image data. */
export function hasJpegMetadata(bytes: Uint8Array): boolean {
  if (!isJpeg(bytes)) return false;
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1]!;
    if (marker === SOS || marker === EOI) return false;
    if (standalone(marker)) {
      offset += 2;
      continue;
    }
    if (DROPPED.has(marker)) return true;
    offset += 2 + ((bytes[offset + 2]! << 8) | bytes[offset + 3]!);
  }
  return false;
}

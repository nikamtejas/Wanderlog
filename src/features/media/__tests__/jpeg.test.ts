import { hasJpegMetadata, isJpeg, stripJpegMetadata } from '../jpeg';

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** A segment: marker + big-endian length (which counts itself) + payload. */
function segment(marker: number, payload: number[]): number[] {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
}

// A minimal big-endian TIFF header with an IFD0 holding one GPSInfo pointer (tag 0x8825),
// and a GPS IFD with GPSLatitudeRef 'N' (tag 0x0001). Enough to look like real GPS EXIF.
// prettier-ignore
const tiffWithGps = [
  ...ascii('MM'), 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08,
  0x00, 0x01, 0x88, 0x25, 0x00, 0x04, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x1a,
  0x00, 0x00, 0x00, 0x00,
  0x00, 0x01, 0x00, 0x01, 0x00, 0x02, 0x00, 0x00, 0x00, 0x02, ...ascii('N'), 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
];

// prettier-ignore
const jfif = segment(0xe0, [...ascii('JFIF'), 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
const exif = segment(0xe1, [...ascii('Exif'), 0x00, 0x00, ...tiffWithGps]);
const xmp = segment(0xe1, [
  ...ascii('http://ns.adobe.com/xap/1.0/'),
  0x00,
  ...ascii('<x:xmpmeta exif:GPSLatitude="52,31N"/>'),
]);
const iptc = segment(0xed, [...ascii('Photoshop 3.0'), 0x00, 0x01, 0x02]);
const comment = segment(0xfe, ascii('Taken at home'));
const icc = segment(0xe2, [...ascii('ICC_PROFILE'), 0x00, 0x01, 0x01, 0x10, 0x20]);
const dqt = segment(0xdb, [0x00, ...new Array<number>(64).fill(1)]);
const sof = segment(0xc0, [0x08, 0x00, 0x10, 0x00, 0x10, 0x01, 0x01, 0x11, 0x00]);
// Scan header, then entropy-coded data with a stuffed 0xFF00 and a restart marker inside.
// prettier-ignore
const scan = [...segment(0xda, [0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]), 0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56];
const SOI = [0xff, 0xd8];
const EOI = [0xff, 0xd9];

const jpeg = (...parts: number[][]) => Uint8Array.from(parts.flat());

describe('stripJpegMetadata', () => {
  const original = jpeg(SOI, jfif, exif, xmp, iptc, comment, icc, dqt, sof, scan, EOI);
  const stripped = stripJpegMetadata(original);

  it('removes the Exif segment with its GPS data', () => {
    const text = String.fromCharCode(...stripped);
    expect(text).not.toContain('Exif\0\0');
    expect(text).not.toContain('MM\0*');
    expect(hasJpegMetadata(original)).toBe(true);
    expect(hasJpegMetadata(stripped)).toBe(false);
  });

  it('removes XMP, IPTC and comments, which can also hold a location', () => {
    const text = String.fromCharCode(...stripped);
    expect(text).not.toContain('GPSLatitude');
    expect(text).not.toContain('Photoshop');
    expect(text).not.toContain('Taken at home');
  });

  it('keeps everything that draws the image, byte for byte and in order', () => {
    expect(stripped).toEqual(jpeg(SOI, jfif, icc, dqt, sof, scan, EOI));
  });

  it('leaves a JPEG without metadata unchanged', () => {
    const clean = jpeg(SOI, jfif, dqt, sof, scan, EOI);
    expect(stripJpegMetadata(clean)).toEqual(clean);
  });

  it('handles fill bytes before a marker', () => {
    const padded = jpeg(SOI, [0xff, 0xff], exif, dqt, sof, scan, EOI);
    expect(hasJpegMetadata(stripJpegMetadata(padded))).toBe(false);
  });

  it('rejects files that are not JPEGs or are cut off', () => {
    expect(isJpeg(Uint8Array.from(ascii('\x89PNG')))).toBe(false);
    expect(() => stripJpegMetadata(Uint8Array.from(ascii('\x89PNG\r\n')))).toThrow('Not a JPEG');
    expect(() => stripJpegMetadata(jpeg(SOI, exif.slice(0, 10)))).toThrow('Truncated');
  });
});

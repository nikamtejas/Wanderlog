/** Upload sizes, longest edge in pixels. File names match the r2-upload function. */
export const PHOTO_SIZES = [
  { file: 'sm.jpg', maxEdge: 400, compress: 0.7 }, // lists and grids
  { file: 'md.jpg', maxEdge: 1200, compress: 0.8 }, // full screen on a phone
  { file: 'lg.jpg', maxEdge: 2048, compress: 0.85 }, // the kept "original" (travel book later)
] as const;

export type PhotoFile = (typeof PHOTO_SIZES)[number]['file'];

/** Resize so the longest edge fits; null when the photo is already small enough (never upscale). */
export function resizeFor(
  width: number,
  height: number,
  maxEdge: number,
): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= maxEdge) return null;
  return width >= height ? { width: maxEdge } : { height: maxEdge };
}

/** Uploaded video limits: keeps uploads within R2's free tier and phone memory. */
export const MAX_VIDEO_SECONDS = 120;
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

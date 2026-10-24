import type { MediaUrls } from '../media/types';

// The book embeds its photos as data URIs, so the PDF is complete on its own and the print
// view never fetches anything. Lists use md.jpg (1200 px), enough for half an A4 page; the
// cover uses lg.jpg (2048 px) for a full page.

const CONCURRENCY = 4;

function readAsDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('No data'));
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsDataURL(blob);
  });
}

async function download(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return readAsDataUri(await response.blob());
}

/**
 * Loads the photos (a few at a time). Returns what loaded and how many didn't; the book leaves
 * those out rather than failing.
 */
export async function loadBookImages(
  ids: readonly string[],
  urls: Readonly<Record<string, MediaUrls>>,
  coverId: string | null,
  onProgress: (done: number, total: number) => void,
): Promise<{ images: Record<string, string>; failed: number }> {
  const images: Record<string, string> = {};
  let done = 0;
  let failed = 0;
  let next = 0;
  onProgress(0, ids.length);

  const worker = async () => {
    while (next < ids.length) {
      const id = ids[next++]!;
      const files = urls[id];
      const url =
        (id === coverId ? (files?.['lg.jpg'] ?? files?.['md.jpg']) : files?.['md.jpg']) ??
        files?.['lg.jpg'];
      try {
        if (!url) throw new Error('No URL');
        images[id] = await download(url);
      } catch {
        failed += 1;
      }
      done += 1;
      onProgress(done, ids.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, ids.length) }, worker));
  return { images, failed };
}

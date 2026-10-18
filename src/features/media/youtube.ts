const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);

/** The 11-character video id from any common YouTube link, or null. */
export function parseYouTubeId(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim().replace(/^(?!https?:\/\/)/, 'https://'));
  } catch {
    return null;
  }
  if (!HOSTS.has(url.hostname)) return null;

  const [first, second] = url.pathname.split('/').filter(Boolean);
  const id =
    url.hostname === 'youtu.be'
      ? first
      : first === 'watch'
        ? url.searchParams.get('v')
        : first === 'shorts' || first === 'embed' || first === 'live'
          ? second
          : null;
  return id && ID.test(id) ? id : null;
}

/** The one form we store; the database accepts only youtube.com / youtu.be links. */
export const youTubeUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/** YouTube's own thumbnail, free and without an API key. */
export const youTubeThumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

import {
  isShareToken,
  parseSharedTrip,
  renderPreviewHtml,
  sharePagePath,
  shareMeta,
} from '@/features/share/logic';
import type { Json } from '@/types/database';

// The link people share. Chat apps' crawlers don't run JavaScript, so this server route
// answers with Open Graph tags (title, story, cover photo) and sends people on to the page.
// It reads share_trip with the public anon key, exactly like a signed-out visitor.

const CACHE_SECONDS = 300;

async function loadSharedTrip(token: string) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  const response = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/share_trip`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_token: token }),
  });
  if (!response.ok) return null;
  return parseSharedTrip((await response.json()) as Json);
}

export async function GET(request: Request, { token = '' }: Record<string, string>) {
  const origin = process.env.EXPO_PUBLIC_SHARE_BASE_URL || new URL(request.url).origin;
  const pageUrl = `${origin.replace(/\/+$/, '')}${sharePagePath(token)}`;
  const doc = isShareToken(token) ? await loadSharedTrip(token).catch(() => null) : null;
  const html = renderPreviewHtml(
    shareMeta(doc, pageUrl, process.env.EXPO_PUBLIC_R2_PUBLIC_BASE_URL),
  );
  return new Response(html, {
    status: doc ? 200 : 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // Short, so turning a link off or changing privacy reaches previews quickly.
      'Cache-Control': `public, max-age=${CACHE_SECONDS}`,
      'X-Robots-Tag': 'noindex',
    },
  });
}

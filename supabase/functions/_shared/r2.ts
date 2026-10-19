import { AwsClient } from 'npm:aws4fetch@1.0.20';

import type { MediaBucket } from './media.ts';

/** Signed URLs stay valid this long. The app refreshes view URLs before they run out. */
export const SIGNED_URL_SECONDS = 60 * 60;

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing Edge Function secret ${name}`);
  return value;
}

// R2 speaks the S3 API. Locally the same code talks to Supabase Storage's S3 endpoint.
const client = new AwsClient({
  accessKeyId: env('R2_ACCESS_KEY_ID'),
  secretAccessKey: env('R2_SECRET_ACCESS_KEY'),
  region: Deno.env.get('R2_REGION') ?? 'auto',
  service: 's3',
});

const endpoint = env('R2_ENDPOINT').replace(/\/$/, '');
const publicBaseUrl = env('R2_PUBLIC_BASE_URL').replace(/\/$/, '');

const bucketNames: Record<MediaBucket, string> = {
  private: Deno.env.get('R2_BUCKET_PRIVATE') ?? 'media-private',
  public: Deno.env.get('R2_BUCKET_PUBLIC') ?? 'media-public',
};

function objectUrl(bucket: MediaBucket, key: string): URL {
  const path = key.split('/').map(encodeURIComponent).join('/');
  return new URL(`${endpoint}/${bucketNames[bucket]}/${path}`);
}

async function presign(url: URL, method: string, headers?: HeadersInit): Promise<string> {
  url.searchParams.set('X-Amz-Expires', String(SIGNED_URL_SECONDS));
  const signed = await client.sign(new Request(url, { method, headers }), {
    // allHeaders: aws4fetch skips Content-Type by default; signing it stops uploads of other
    // types (e.g. HTML into the public bucket).
    aws: { signQuery: true, allHeaders: true },
  });
  return signed.url;
}

/** A PUT URL for one file. The upload must send the same Content-Type, which is signed. */
export function signUpload(bucket: MediaBucket, key: string, contentType: string) {
  return presign(objectUrl(bucket, key), 'PUT', { 'Content-Type': contentType });
}

/** Public files are served as is; private ones need a short-lived signed GET. */
export function viewUrl(bucket: MediaBucket, key: string): Promise<string> | string {
  if (bucket === 'public') return `${publicBaseUrl}/${key}`;
  return presign(objectUrl(bucket, key), 'GET');
}

export async function deleteObject(bucket: MediaBucket, key: string): Promise<void> {
  const response = await client.fetch(objectUrl(bucket, key), { method: 'DELETE' });
  // S3 answers 204 for deleted and for already missing objects.
  if (!response.ok && response.status !== 404) {
    throw new Error(`R2 delete failed with ${response.status}`);
  }
}

/** Copies a file to the other bucket (same key). R2 and S3 copy server side. */
export async function copyObject(from: MediaBucket, to: MediaBucket, key: string): Promise<void> {
  const source = `/${bucketNames[from]}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const response = await client.fetch(objectUrl(to, key), {
    method: 'PUT',
    headers: { 'x-amz-copy-source': source },
  });
  if (!response.ok) throw new Error(`R2 copy failed with ${response.status}`);
}

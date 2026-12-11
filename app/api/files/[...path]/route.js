import { me, roleOf } from '@/lib/auth';
import { readJSON, projectPath, blobGet as get } from '@/lib/store';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req, { params }) {
  const { path } = await params; const pathname = path.map(decodeURIComponent).join('/');
  const m = /^files\/([a-z0-9]+)\//i.exec(pathname); if (!m) return new Response('Not found', { status: 404 });
  const u = await me(); if (!u) return new Response('Sign in first', { status: 401 });
  const p = await readJSON(projectPath(m[1])); if (!p || !roleOf(p.data, u)) return new Response('Not found', { status: 404 });
  const r = await get(pathname, { access: 'private', ifNoneMatch: req.headers.get('if-none-match') || undefined });
  if (!r) return new Response('Not found', { status: 404 });
  if (r.statusCode === 304) return new Response(null, { status: 304, headers: { etag: r.blob.etag } });
  return new Response(r.stream, { headers: { 'content-type': r.blob.contentType || 'application/pdf', 'content-length': String(r.blob.size), etag: r.blob.etag, 'cache-control': 'private, max-age=3600' } });
}

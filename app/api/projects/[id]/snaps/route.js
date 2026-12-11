import { me, roleOf, canEdit, json } from '@/lib/auth';
import { readJSON, writeJSON, projectPath, metaPath, snapsPath, metaOf , latestVersion } from '@/lib/store';
export const dynamic = 'force-dynamic';

export async function GET(_req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const r = await readJSON(projectPath(id)); if (!r || !roleOf(r.data, u)) return json({ error: 'Not found' }, 404);
  const s = await readJSON(snapsPath(id));
  return json(s ? s.data : { snaps: {}, ref: {} });
}

export async function PUT(req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const r = await readJSON(projectPath(id)); if (!r) return json({ error: 'Not found' }, 404);
  if (!canEdit(roleOf(r.data, u))) return json({ error: 'Not allowed' }, 403);
  const body = await req.json().catch(() => null); if (!body) return json({ error: 'Bad request' }, 400);
  await writeJSON(snapsPath(id), { snaps: body.snaps || {}, ref: body.ref || {} });
  if (!r.data.hasSnaps) { r.data.hasSnaps = true; await writeJSON(projectPath(id), r.data); await writeJSON(metaPath(id), metaOf(r.data, await latestVersion(id, r.data))); }
  return json({ ok: true });
}

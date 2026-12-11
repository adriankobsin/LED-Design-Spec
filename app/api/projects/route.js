import { me, roleOf, json } from '@/lib/auth';
import { readJSON, writeJSON, listAll, projectPath, metaPath, metaOf } from '@/lib/store';
export const dynamic = 'force-dynamic';

export async function GET() {
  const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const blobs = (await listAll('projects/')).filter(b => b.pathname.endsWith('/meta.json'));
  const metas = (await Promise.all(blobs.map(b => readJSON(b.pathname).catch(() => null)))).filter(Boolean).map(r => r.data);
  const mine = metas.map(m => ({ ...m, role: roleOf(m, u) })).filter(m => m.role).map(({ ownerId, ...m }) => m)
    .sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  return json({ projects: mine, me: { email: u.email, name: u.name } });
}

export async function POST(req) {
  const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim().slice(0, 120) || 'Untitled project';
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const now = new Date().toISOString();
  const p = { id, name, ownerId: u.userId, ownerEmail: u.email, members: [], created: now, updated: now, updatedBy: u.email, version: 1, sheets: [], state: null, hasSnaps: false };
  await writeJSON(projectPath(id), p);
  await writeJSON(metaPath(id), metaOf(p));
  return json({ id, version: 1 }, 201);
}

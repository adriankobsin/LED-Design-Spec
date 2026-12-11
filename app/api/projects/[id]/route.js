import { me, roleOf, canEdit, json } from '@/lib/auth';
import { readJSON, writeJSON, deletePrefix, projectPath, metaPath, metaOf, latestVersion, writeVersion, pruneVersions } from '@/lib/store';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function load(id, u) {
  if (!/^[a-z0-9]{6,40}$/i.test(id)) return { err: json({ error: 'Not found' }, 404) };
  const r = await readJSON(projectPath(id));
  if (!r) return { err: json({ error: 'Not found' }, 404) };
  const role = roleOf(r.data, u);
  if (!role) return { err: json({ error: 'Not found' }, 404) };
  return { p: r.data, role };
}

export async function GET(_req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { p, role, err } = await load(id, u); if (err) return err;
  const v = await latestVersion(id, p);
  const { ownerId, members, state, sheets, version, ...rest } = p;
  return json({ ...rest, role, me: u.email, version: v.version, state: v.state, sheets: v.sheets || [], updated: v.updated, updatedBy: v.updatedBy });
}

export async function PUT(req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { p, role, err } = await load(id, u); if (err) return err;
  if (!canEdit(role)) return json({ error: 'You can view this project but not edit it' }, 403);
  const body = await req.json().catch(() => null);
  if (!body || !body.state || !Array.isArray(body.state.lines)) return json({ error: 'Bad request' }, 400);
  const cur = await latestVersion(id, p);
  if (body.baseVersion !== cur.version) return json({ error: 'conflict', version: cur.version, updatedBy: cur.updatedBy, updated: cur.updated }, 409);
  const sheets = Array.isArray(body.sheets) ? body.sheets.filter(s => typeof s.file === 'string' && s.file.startsWith(`files/${id}/`)) : (cur.sheets || []);
  const next = { version: cur.version + 1, state: body.state, sheets, updated: new Date().toISOString(), updatedBy: u.email };
  try { await writeVersion(id, next); }
  catch (e) { const now = await latestVersion(id, p); return json({ error: 'conflict', version: now.version, updatedBy: now.updatedBy, updated: now.updated }, 409); }
  await writeJSON(metaPath(id), metaOf(p, next));
  pruneVersions(id).catch(() => {});
  return json({ version: next.version, updated: next.updated });
}

export async function PATCH(req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { p, role, err } = await load(id, u); if (err) return err;
  if (role !== 'owner') return json({ error: 'Only the owner can rename the project' }, 403);
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim().slice(0, 120); if (!name) return json({ error: 'Name required' }, 400);
  const v = await latestVersion(id, p);
  p.name = name; await writeJSON(projectPath(id), p); await writeJSON(metaPath(id), metaOf(p, v));
  return json({ ok: true });
}

export async function DELETE(_req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { role, err } = await load(id, u); if (err) return err;
  if (role !== 'owner') return json({ error: 'Only the owner can delete the project' }, 403);
  await deletePrefix(`files/${id}/`); await deletePrefix(`projects/${id}/`);
  return json({ ok: true });
}

import { me, roleOf, canEdit, json } from '@/lib/auth';
import { readJSON, writeJSON, deletePrefix, projectPath, metaPath, metaOf } from '@/lib/store';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function load(id, u) {
  if (!/^[a-z0-9]{6,40}$/i.test(id)) return { err: json({ error: 'Not found' }, 404) };
  const r = await readJSON(projectPath(id));
  if (!r) return { err: json({ error: 'Not found' }, 404) };
  const role = roleOf(r.data, u);
  if (!role) return { err: json({ error: 'Not found' }, 404) };
  return { p: r.data, etag: r.etag, role };
}

export async function GET(_req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { p, role, err } = await load(id, u); if (err) return err;
  const { ownerId, members, ...rest } = p;
  return json({ ...rest, role, me: u.email });
}

export async function PUT(req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { p, role, etag, err } = await load(id, u); if (err) return err;
  if (!canEdit(role)) return json({ error: 'You can view this project but not edit it' }, 403);
  const body = await req.json().catch(() => null);
  if (!body || !body.state || !Array.isArray(body.state.lines)) return json({ error: 'Bad request' }, 400);
  if (body.baseVersion !== p.version) return json({ error: 'conflict', version: p.version, updatedBy: p.updatedBy, updated: p.updated }, 409);
  p.state = body.state;
  if (Array.isArray(body.sheets)) p.sheets = body.sheets.filter(s => typeof s.file === 'string' && s.file.startsWith(`files/${id}/`));
  p.version += 1; p.updated = new Date().toISOString(); p.updatedBy = u.email;
  try { await writeJSON(projectPath(id), p, etag); }
  catch (e) { return json({ error: 'conflict', version: p.version - 1, updatedBy: 'another session' }, 409); }
  await writeJSON(metaPath(id), metaOf(p));
  return json({ version: p.version, updated: p.updated });
}

export async function PATCH(req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { p, role, etag, err } = await load(id, u); if (err) return err;
  if (role !== 'owner') return json({ error: 'Only the owner can rename the project' }, 403);
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim().slice(0, 120); if (!name) return json({ error: 'Name required' }, 400);
  p.name = name; await writeJSON(projectPath(id), p, etag); await writeJSON(metaPath(id), metaOf(p));
  return json({ ok: true });
}

export async function DELETE(_req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { role, err } = await load(id, u); if (err) return err;
  if (role !== 'owner') return json({ error: 'Only the owner can delete the project' }, 403);
  await deletePrefix(`files/${id}/`); await deletePrefix(`projects/${id}/`);
  return json({ ok: true });
}

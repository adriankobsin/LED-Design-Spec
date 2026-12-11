import { me, roleOf, json } from '@/lib/auth';
import { readJSON, writeJSON, projectPath, metaPath, metaOf , latestVersion } from '@/lib/store';
export const dynamic = 'force-dynamic';

async function load(id, u) {
  const r = await readJSON(projectPath(id)); if (!r) return { err: json({ error: 'Not found' }, 404) };
  const role = roleOf(r.data, u); if (!role) return { err: json({ error: 'Not found' }, 404) };
  return { p: r.data, role };
}

export async function GET(_req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { p, err } = await load(id, u); if (err) return err;
  return json({ ownerEmail: p.ownerEmail, members: p.members || [] });
}

export async function POST(req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { p, role, err } = await load(id, u); if (err) return err;
  if (role !== 'owner') return json({ error: 'Only the owner can share this project' }, 403);
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase(); const r = body.role === 'viewer' ? 'viewer' : 'editor';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid email address' }, 400);
  if (email === String(p.ownerEmail).toLowerCase()) return json({ error: 'That is the owner' }, 400);
  p.members = (p.members || []).filter(m => m.email !== email).concat([{ email, role: r, added: new Date().toISOString() }]);
  await writeJSON(projectPath(id), p); await writeJSON(metaPath(id), metaOf(p, await latestVersion(id, p)));
  return json({ members: p.members });
}

export async function DELETE(req, { params }) {
  const { id } = await params; const u = await me(); if (!u) return json({ error: 'Sign in first' }, 401);
  const { p, role, err } = await load(id, u); if (err) return err;
  const body = await req.json().catch(() => ({})); const email = String(body.email || '').toLowerCase();
  if (role !== 'owner' && !u.emails.includes(email)) return json({ error: 'Only the owner can remove people' }, 403);
  p.members = (p.members || []).filter(m => m.email !== email);
  await writeJSON(projectPath(id), p); await writeJSON(metaPath(id), metaOf(p, await latestVersion(id, p)));
  return json({ members: p.members });
}

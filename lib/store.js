import { get as bget, put as bput, list as blist, del as bdel } from '@vercel/blob';
import fs from 'node:fs'; import path from 'node:path';
const MOCK = process.env.LOCAL_MOCK === '1';
const mroot = () => path.join(process.cwd(), '.mock');
const get = MOCK ? async (p) => { const f = path.join(mroot(), p); if (!fs.existsSync(f)) return null; const buf = fs.readFileSync(f); return { statusCode: 200, stream: new Blob([buf]).stream(), blob: { etag: String(fs.statSync(f).mtimeMs), contentType: p.endsWith('.json') ? 'application/json' : 'application/pdf', size: buf.length } }; } : bget;
const put = MOCK ? async (p, body) => { const f = path.join(mroot(), p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); return { pathname: p }; } : bput;
const list = MOCK ? async ({ prefix }) => { const out = []; const walk = d => { if (!fs.existsSync(d)) return; for (const n of fs.readdirSync(d)) { const f = path.join(d, n); if (fs.statSync(f).isDirectory()) walk(f); else out.push({ pathname: path.relative(mroot(), f), url: path.relative(mroot(), f) }); } }; walk(path.join(mroot(), prefix)); return { blobs: out, hasMore: false }; } : blist;
const del = MOCK ? async (urls) => { for (const u of urls) fs.rmSync(path.join(mroot(), u), { force: true }); } : bdel;
export { get as blobGet };

export async function readJSON(pathname) {
  const r = await get(pathname, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  const text = await new Response(r.stream).text();
  return { data: JSON.parse(text), etag: r.blob.etag };
}

export async function writeJSON(pathname, data, etag) {
  return put(pathname, JSON.stringify(data), {
    access: 'private', contentType: 'application/json', addRandomSuffix: false,
    allowOverwrite: true, cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag } : {}),
  });
}

export async function listAll(prefix) {
  const out = []; let cursor;
  do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  return out;
}

export async function deletePrefix(prefix) {
  const blobs = await listAll(prefix);
  for (let i = 0; i < blobs.length; i += 100) await del(blobs.slice(i, i + 100).map(b => b.url));
}

export const projectPath = id => `projects/${id}/project.json`;
export const metaPath = id => `projects/${id}/meta.json`;
export const snapsPath = id => `projects/${id}/snaps.json`;

export function metaOf(p) {
  return { id: p.id, name: p.name, ownerId: p.ownerId, ownerEmail: p.ownerEmail, members: p.members || [],
    created: p.created, updated: p.updated, updatedBy: p.updatedBy || '', sheets: (p.sheets || []).length,
    lines: (p.state && p.state.lines || []).length };
}

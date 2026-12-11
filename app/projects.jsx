'use client';
import { useEffect, useState } from 'react';
import { UserButton } from '@clerk/nextjs';
import { upload } from '@vercel/blob/client';
import JSZip from 'jszip';

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.error) || 'HTTP ' + r.status);
  return j;
}
const when = s => { try { return new Date(s).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch { return s; } };

export default function Projects() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(null);

  const load = () => api('GET', '/api/projects').then(setData).catch(e => setErr(e.message));
  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault(); setBusy(true);
    try { const { id } = await api('POST', '/api/projects', { name: name || 'Untitled project' }); location.href = '/p/' + id; }
    catch (e) { setErr(e.message); setBusy(false); }
  }

  async function importPack(file) {
    if (!file) return; setErr(''); setBusy(true);
    try {
      setProg({ t: 'Reading ' + file.name + '…', f: 0 });
      const zip = await JSZip.loadAsync(file);
      const pj = zip.file('pack.json'); if (!pj) throw new Error('This zip is not a takeoff pack (pack.json missing).');
      const pack = JSON.parse(await pj.async('string'));
      const { id, version } = await api('POST', '/api/projects', { name: pack.name || file.name.replace(/\.zip$/i, '') });
      const sheets = pack.sheets; let done = 0; const fileMap = {};
      const uniq = [...new Set(sheets.map(s => s.zipPath))];
      const work = uniq.slice();
      const worker = async () => {
        while (work.length) {
          const zp = work.shift(); const blob = await zip.file(zp).async('blob');
          const fname = zp.split('/').pop();
          const r = await upload(`files/${id}/${fname}`, new File([blob], fname, { type: 'application/pdf' }), { access: 'private', handleUploadUrl: '/api/upload', clientPayload: id, multipart: blob.size > 8e6 });
          fileMap[zp] = r.pathname; done++;
          setProg({ t: `Uploading drawings… ${done} of ${uniq.length}`, f: done / uniq.length });
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      const outSheets = sheets.map(({ zipPath, ...s }) => ({ ...s, file: fileMap[zipPath] }));
      setProg({ t: 'Saving project…', f: 1 });
      if (pack.snaps || pack.ref) await api('PUT', `/api/projects/${id}/snaps`, { snaps: pack.snaps || {}, ref: pack.ref || {} });
      const p = await api('GET', `/api/projects/${id}`);
      await api('PUT', `/api/projects/${id}`, { baseVersion: p.version, state: pack.state, sheets: outSheets });
      location.href = '/p/' + id;
    } catch (e) { setErr('Import failed: ' + e.message); setBusy(false); setProg(null); }
  }

  async function remove(p) {
    if (!confirm(`Delete “${p.name}” with all its drawings and lines? This cannot be undone.`)) return;
    try { await api('DELETE', '/api/projects/' + p.id); load(); } catch (e) { setErr(e.message); }
  }

  return (
    <div className="wrap">
      <div className="top"><div className="mark">W</div><h1>Wave LED takeoff</h1><span className="sp" />{data && <span className="sub">{data.me.email}</span>}{process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? <UserButton /> : null}</div>
      <div className="card">
        <h2>New project</h2>
        <form className="row" onSubmit={create}>
          <input className="txt" placeholder="Project name, e.g. MY Albatros" value={name} onChange={e => setName(e.target.value)} aria-label="Project name" />
          <button className="btn pri" disabled={busy}>Create</button>
          <label className="btn" style={{ cursor: busy ? 'default' : 'pointer' }}>Import pack (.zip)
            <input type="file" accept=".zip,application/zip" hidden disabled={busy} onChange={e => importPack(e.target.files[0])} /></label>
        </form>
        <p className="note">After creating a project, open it and add drawings under <b>Section → Drawings &amp; scale</b>. A pack is a .zip exported from the takeoff tool with drawings and lines together.</p>
        {prog && <div><div className="sub">{prog.t}</div><div className="pbar"><i style={{ width: Math.round(prog.f * 100) + '%' }} /></div></div>}
        {err && <p className="err">{err}</p>}
      </div>
      <h2 style={{ marginTop: 26 }}>Projects</h2>
      {!data && !err && <p className="sub">Loading…</p>}
      {data && !data.projects.length && <p className="sub">No projects yet. Create one above, or ask a colleague to share theirs with {data.me.email}.</p>}
      <div className="list">
        {data && data.projects.map(p => (
          <div key={p.id} className="row" style={{ gap: 8 }}>
            <a className="proj" href={'/p/' + p.id} style={{ flex: 1 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{p.name}</b>
                <div className="sub">{p.sheets} drawing{p.sheets === 1 ? '' : 's'} · {p.lines} LED line{p.lines === 1 ? '' : 's'} · updated {when(p.updated)}{p.updatedBy ? ' by ' + p.updatedBy : ''}</div>
                <div className="sub">Owner {p.ownerEmail}{p.members.length ? ` · shared with ${p.members.length}` : ''}</div>
              </div>
              <span className="pill">{p.role === 'owner' ? 'Owner' : p.role === 'editor' ? 'Can edit' : 'View only'}</span>
            </a>
            {p.role === 'owner' && <button className="btn" onClick={() => remove(p)} aria-label={'Delete ' + p.name}>Delete</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

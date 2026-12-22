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

  const [q, setQ] = useState('');
  const [sort, setSort] = useState('recent');
  const list = data ? data.projects.filter(p => !q || (p.name + ' ' + p.ownerEmail).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : String(b.updated).localeCompare(String(a.updated))) : [];
  const tot = data ? data.projects.reduce((t, p) => { const s = p.summary || {}; t.n++; t.sheets += p.sheets || 0; t.m += s.m || 0; t.fx += (s.fx ?? p.fx) || 0; t.kw += (s.w || 0) / 1000; if (p.summary) t.hs = true; return t; }, { hs: false, n: 0, sheets: 0, m: 0, fx: 0, kw: 0 }) : null;
  const num = (v, d = 0) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
  const STEPS = [['dw', 'Drawings'], ['strips', 'LED strips'], ['fx', 'Fixtures'], ['lux', 'Lux & 3D'], ['power', 'Power'], ['el', 'Schematics'], ['sum', 'Export']];

  return (
    <div className="wrap dash">
      <div className="top"><div className="mark">W</div><div><h1>Wave lighting design</h1><div className="sub">LED takeoff, fixtures, lux, power and schematics in one place</div></div><span className="sp" />{data && <span className="sub hide-s">{data.me.email}</span>}{process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? <UserButton /> : null}</div>

      {tot && tot.n > 0 && <div className="kpis">
        <div className="kpi"><b>{tot.n}</b><span>projects</span></div>
        <div className="kpi"><b>{num(tot.sheets)}</b><span>drawings</span></div>
        <div className="kpi"><b>{tot.hs ? num(tot.m) : '–'}</b><span>m of LED</span></div>
        <div className="kpi"><b>{num(tot.fx)}</b><span>fixtures</span></div>
        <div className="kpi"><b>{tot.hs ? num(tot.kw, 1) : '–'}</b><span>kW connected</span></div>
      </div>}

      <div className="card newp">
        <div style={{ flex: 1, minWidth: 260 }}>
          <h2>Start a new project</h2>
          <form className="row" onSubmit={create}>
            <input className="txt" placeholder="Project name, e.g. MY Albatros" value={name} onChange={e => setName(e.target.value)} aria-label="Project name" />
            <button className="btn pri" disabled={busy}>Create project</button>
            <label className="btn" style={{ cursor: busy ? 'default' : 'pointer' }}>Import pack (.zip)
              <input type="file" accept=".zip,application/zip" hidden disabled={busy} onChange={e => importPack(e.target.files[0])} /></label>
          </form>
          {prog && <div><div className="sub">{prog.t}</div><div className="pbar"><i style={{ width: Math.round(prog.f * 100) + '%' }} /></div></div>}
          {err && <p className="err">{err}</p>}
        </div>
        <ol className="flow" aria-label="How a project is built">{STEPS.map(([k, l], i) => <li key={k}><span>{i + 1}</span>{l}</li>)}</ol>
      </div>

      <div className="lhead">
        <h2>Projects</h2><span className="sp" />
        {data && data.projects.length > 3 && <input className="txt srch" placeholder="Search projects" value={q} onChange={e => setQ(e.target.value)} aria-label="Search projects" />}
        <select className="txt sel" value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort projects"><option value="recent">Recently updated</option><option value="name">Name A–Z</option></select>
      </div>
      {!data && !err && <p className="sub">Loading…</p>}
      {data && !data.projects.length && <div className="card empty"><b>No projects yet.</b><p className="sub">Create one above, or ask a colleague to share theirs with {data.me.email}.</p></div>}
      <div className="grid">
        {list.map(p => { const s = p.summary || {}; const fx = s.fx ?? p.fx ?? 0; const href = '/p/' + p.id; return (
          <article key={p.id} className="pc">
            <a className="pcmain" href={href}>
              <div className="pct"><b>{p.name}</b><span className="pill">{p.role === 'owner' ? 'Owner' : p.role === 'editor' ? 'Can edit' : 'View only'}</span></div>
              {(p.decks && p.decks.length > 0) && <div className="decks">{p.decks.map(d => <span key={d}>{d}</span>)}</div>}
              <div className="stats">
                <div><b>{p.sheets || 0}</b><span>drawings</span></div>
                <div><b>{s.m != null ? num(s.m) : (p.lines || 0)}</b><span>{s.m != null ? 'm LED' : 'LED lines'}</span></div>
                <div><b>{fx}</b><span>fixtures</span></div>
                <div><b>{s.drv != null ? s.drv : '–'}</b><span>drivers</span></div>
                <div><b>{s.w != null ? num(s.w / 1000, 1) : '–'}</b><span>kW</span></div>
              </div>
              <div className="sub">Updated {when(p.updated)}{p.updatedBy ? ' by ' + p.updatedBy : ''}{p.role !== 'owner' ? ' · owner ' + p.ownerEmail : (p.members.length ? ` · shared with ${p.members.length}` : '')}</div>
            </a>
            <div className="pca">
              <a className="btn pri" href={href}>Open</a>
              <a className="btn" href={href + '?step=lux'}>3D</a>
              <a className="btn" href={href + '?step=el'}>Schematics</a>
              <a className="btn" href={href + '?step=sum'}>Export</a>
              <span className="sp" />
              {p.role === 'owner' && <button className="btn ghost" onClick={() => remove(p)} aria-label={'Delete ' + p.name}>Delete</button>}
            </div>
          </article>); })}
      </div>
      {data && data.projects.length > 0 && !list.length && <p className="sub">No project matches “{q}”.</p>}
    </div>
  );
}

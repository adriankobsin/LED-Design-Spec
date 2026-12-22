'use client';
import { useEffect } from 'react';
import { upload } from '@vercel/blob/client';
import SHELL from './shell';

function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.async = false; s.dataset.src = src;
    s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.body.appendChild(s);
  });
}

export default function Editor({ id }) {
  useEffect(() => {
    document.body.classList.add('editor');
    let link = document.createElement('link'); link.rel = 'stylesheet'; link.href = '/editor.css?v=24'; document.head.appendChild(link);
    (async () => {
      try {
        for (const s of ['/vendor/pdf.min.js', '/vendor/pdf-lib.min.js', '/vendor/xlsx.full.min.js', '/lighting.js?v=24', '/editor.js?v=24', '/workspace.js?v=24']) await loadScript(s);
        await window.startEditor({ projectId: id, upload });
      } catch (e) { const t = document.querySelector('#loadTxt'); if (t) t.textContent = 'Could not start the editor: ' + e.message; }
    })();
    return () => { document.body.classList.remove('editor'); link.remove(); };
  }, [id]);
  return <div style={{ height: '100vh' }} dangerouslySetInnerHTML={{ __html: SHELL }} />;
}

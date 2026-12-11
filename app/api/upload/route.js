import { handleUpload } from '@vercel/blob/client';
import { me, roleOf, canEdit, json } from '@/lib/auth';
import { readJSON, projectPath } from '@/lib/store';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const body = await request.json();
  try {
    const result = await handleUpload({
      body, request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const u = await me(); if (!u) throw new Error('Sign in first');
        const id = String(clientPayload || '');
        const r = await readJSON(projectPath(id));
        if (!r || !canEdit(roleOf(r.data, u))) throw new Error('You cannot add drawings to this project');
        if (!pathname.startsWith(`files/${id}/`)) throw new Error('Bad upload path');
        return { allowedContentTypes: ['application/pdf'], maximumSizeInBytes: 300 * 1024 * 1024, addRandomSuffix: true };
      },
    });
    return Response.json(result);
  } catch (e) {
    return json({ error: e.message || 'Upload refused' }, 400);
  }
}

import { auth, currentUser } from '@clerk/nextjs/server';

export async function me() {
  if (process.env.LOCAL_MOCK === '1') return { userId: 'u_mock', emails: ['adrian@waveavi.com'], email: 'adrian@waveavi.com', name: 'Adrian' };
  const { userId } = await auth();
  if (!userId) return null;
  const u = await currentUser();
  const emails = (u?.emailAddresses || []).filter(e => !e.verification || e.verification.status === 'verified').map(e => e.emailAddress.toLowerCase());
  const primary = (u?.primaryEmailAddress?.emailAddress || emails[0] || '').toLowerCase();
  return { userId, emails, email: primary, name: [u?.firstName, u?.lastName].filter(Boolean).join(' ') || primary };
}

export function roleOf(p, u) {
  if (!p || !u) return null;
  if (p.ownerId === u.userId) return 'owner';
  const m = (p.members || []).find(m => u.emails.includes(String(m.email).toLowerCase()));
  return m ? m.role : null;
}

export const canEdit = r => r === 'owner' || r === 'editor';
export const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

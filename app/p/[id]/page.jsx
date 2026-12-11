import Editor from './editor';
export const dynamic = 'force-dynamic';
export default async function Page({ params }) { const { id } = await params; return <Editor id={id} />; }

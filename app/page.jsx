import Projects from './projects';
import { hasClerk, hasBlob } from '@/lib/env';
export const dynamic = 'force-dynamic';

export default function Home() {
  if (!hasClerk || !hasBlob) return (
    <div className="wrap"><div className="top"><div className="mark">W</div><h1>Wave LED takeoff</h1></div>
      <div className="card"><h2>Almost ready</h2>
        <p>The app is deployed but still needs {!hasClerk && !hasBlob ? 'sign-in and storage' : !hasClerk ? 'sign-in' : 'storage'} connected.</p>
        <ul>{!hasClerk && <li>Sign-in: add the <b>Clerk</b> integration from the Vercel Marketplace to this project, then redeploy.</li>}
          {!hasBlob && <li>Storage: connect a private <b>Blob</b> store to this project, then redeploy.</li>}</ul>
      </div></div>);
  return <Projects />;
}

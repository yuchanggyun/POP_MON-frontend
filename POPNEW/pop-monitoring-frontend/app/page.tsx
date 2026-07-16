import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '../lib/auth/session';
import Shell from './_components/Shell';

export default async function Home() {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  const userName = session?.userName ?? '';

  return <Shell userName={userName} />;
}

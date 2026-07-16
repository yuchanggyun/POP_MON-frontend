import { cookies } from 'next/headers';
import Link from 'next/link';
import { MENU_GROUPS } from '../lib/menu';
import { verifySession, SESSION_COOKIE } from '../lib/auth/session';
import LogoutButton from './_components/LogoutButton';

export default async function Home() {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  const userName = session?.userName ?? '';

  return (
    <div className="min-h-screen bg-zinc-100">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white/90 px-6 py-3 backdrop-blur">
        <div>
          <span className="text-sm font-bold tracking-tight text-zinc-900">POP NEW APP</span>
          <span className="ml-2 text-xs text-zinc-500">(POP / 모니터링)</span>
        </div>
        <div className="flex items-center gap-3">
          {userName && <span className="text-xs text-zinc-600">{userName}</span>}
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {MENU_GROUPS.map((group) => (
          <section key={group.fn} className="mb-8">
            <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {group.fn}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {group.links.map((link) => (
                <Link
                  key={link.path}
                  href={link.path}
                  className="group rounded-xl border border-zinc-200 bg-white p-4 transition-all hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
                >
                  <div className="text-sm font-semibold text-zinc-900">{link.label}</div>
                  <div className="mt-1 font-mono text-[11px] text-zinc-400">{link.path}</div>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}

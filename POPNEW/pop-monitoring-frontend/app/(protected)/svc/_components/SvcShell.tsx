'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SVC_MENU } from '../_menu';

export default function SvcShell({
  userName,
  permitted,
  children,
}: {
  userName: string;
  permitted: string[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const allow = new Set(permitted);
  const visible = SVC_MENU.filter((m) => allow.has(m.route));
  const groups = [...new Set(visible.map((m) => m.group))];
  return (
    <div className="flex h-screen bg-zinc-100">
      <aside className="flex w-64 shrink-0 flex-col border-r border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-4 py-3">
          <div className="text-sm font-bold text-zinc-900">서비스 관리</div>
          <div className="text-[11px] text-zinc-500">{userName}</div>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {visible.length === 0 && <p className="px-2 text-xs text-zinc-400">권한 있는 메뉴가 없습니다.</p>}
          {groups.map((g) => (
            <div key={g} className="mb-4">
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">{g}</div>
              {visible
                .filter((m) => m.group === g)
                .map((m) => {
                  const href = `/svc/${m.route}`;
                  const active = pathname === href;
                  return (
                    <Link
                      key={m.route}
                      href={href}
                      className={`block rounded-md px-2 py-1.5 text-[13px] ${active ? 'bg-zinc-900 font-semibold text-white' : 'text-zinc-700 hover:bg-zinc-100'}`}
                    >
                      {m.label}
                    </Link>
                  );
                })}
            </div>
          ))}
        </nav>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col overflow-auto">{children}</main>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { MENU_GROUPS, type MenuLink } from '../../lib/menu';
import LogoutButton from './LogoutButton';

// 좌측 고정 메뉴 + 우측 iframe 프레임 쉘.
// 41개 화면은 무변경 — 선택된 path를 동일출처 iframe으로 로드한다.
export default function Shell({ userName }: { userName: string }) {
  const [selected, setSelected] = useState<MenuLink | null>(null);
  const [menuOpen, setMenuOpen] = useState(true);

  return (
    <div className="flex h-screen bg-zinc-100">
      {/* 좌측 메뉴 (토글) — 숨겨도 우측 iframe은 유지(리로드 없음) */}
      {menuOpen && (
      <aside className="flex w-64 shrink-0 flex-col border-r border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-4 py-3">
          <div className="text-sm font-bold tracking-tight text-zinc-900">POP NEW APP</div>
          <div className="text-[11px] text-zinc-500">(POP / 모니터링)</div>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {MENU_GROUPS.map((group) => (
            <div key={group.fn} className="mb-4">
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                {group.fn}
              </div>
              {group.links.map((link) => {
                const active = selected?.path === link.path;
                return (
                  <button
                    key={link.path}
                    type="button"
                    onClick={() => setSelected(link)}
                    className={`block w-full rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
                      active
                        ? 'bg-zinc-900 font-semibold text-white'
                        : 'text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    {link.label}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
      )}

      {/* 우측 프레임 */}
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-4">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              title={menuOpen ? '메뉴 숨기기' : '메뉴 보이기'}
              aria-label={menuOpen ? '메뉴 숨기기' : '메뉴 보이기'}
              className="shrink-0 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-600 transition-colors hover:bg-zinc-100"
            >
              {menuOpen ? '◀' : '☰'}
            </button>
            {!menuOpen && (
              <span className="shrink-0 text-sm font-bold tracking-tight text-zinc-900">POP NEW APP</span>
            )}
            {selected ? (
              <>
                <span className="truncate text-sm font-semibold text-zinc-900">{selected.label}</span>
                <span className="truncate font-mono text-[11px] text-zinc-400">{selected.path}</span>
              </>
            ) : (
              <span className="text-sm text-zinc-400">좌측 메뉴에서 화면을 선택하세요</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {selected && (
              <a
                href={selected.path}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs text-zinc-600 transition-colors hover:bg-zinc-100"
              >
                새 탭 ↗
              </a>
            )}
            {userName && <span className="text-xs text-zinc-600">{userName}</span>}
            <LogoutButton />
          </div>
        </header>
        <div className="min-h-0 flex-1">
          {selected ? (
            <iframe
              key={selected.path}
              src={selected.path}
              title={selected.label}
              className="h-full w-full border-0 bg-white"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-zinc-400">
              메뉴를 선택하면 이 영역에 화면이 표시됩니다
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

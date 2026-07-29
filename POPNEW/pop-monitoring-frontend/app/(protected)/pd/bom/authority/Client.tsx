"use client";
// app/(protected)/pd/bom/authority/Client.tsx
// BOM 권한 조회 — 원본 2화면(4959 품목별부서권한 / 4960 부서별품목권한)이 같은 SP의
// 태그 분기(D/I/G)를 쓰므로 한 화면에서 전환한다.
//
// ★ `후보 품목`(태그 G)은 **권한 테이블을 타지 않는다**(`_TDAItem` 직접).
//   "권한이 있는 품목 목록"이 아니라 "추가 대상 후보 전체"다 — 라벨로 구분한다.

import { useState } from "react";
import QueryScreen from "../../_shared/QueryScreen";
import type { ScreenSpec } from "../../_shared/types";

export type AuthorityMode = "depts" | "items" | "candidates";

const LABELS: { mode: AuthorityMode; label: string }[] = [
  { mode: "depts", label: "권한 부서 (4960)" },
  { mode: "items", label: "권한 품목 (4959)" },
  { mode: "candidates", label: "후보 품목 (권한 무관)" },
];

export default function AuthorityClient({
  specs,
}: {
  specs: Record<AuthorityMode, ScreenSpec>;
}) {
  const [mode, setMode] = useState<AuthorityMode>("depts");

  return (
    <div className="flex h-full flex-col">
      <nav className="flex gap-1 border-b border-zinc-200 px-4 pt-3">
        {LABELS.map((t) => (
          <button
            key={t.mode}
            type="button"
            onClick={() => setMode(t.mode)}
            className={`rounded-t px-3 py-1.5 text-sm ${
              mode === t.mode
                ? "bg-zinc-800 text-white"
                : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {/* key로 강제 리마운트 — 탭을 바꾸면 이전 탭의 결과가 남지 않는다 */}
      <div className="min-h-0 flex-1">
        <QueryScreen key={mode} spec={specs[mode]} />
      </div>
    </div>
  );
}

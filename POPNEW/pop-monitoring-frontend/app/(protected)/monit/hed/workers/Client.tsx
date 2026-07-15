// app/(protected)/monit/hed/workers/Client.tsx — 인원별 생산현황 조회 (HED 화면36)
"use client";

import { useState } from "react";
import WorkTab from "./_components/WorkTab";
import GapTab from "./_components/GapTab";

type TabKey = "work" | "gap";

const TABS: ReadonlyArray<{ key: TabKey; label: string }> = [
  { key: "work", label: "인원별 작업 현황" },
  { key: "gap", label: "시간 누락 현황" },
];

export default function WorkerStatusClient() {
  const [tab, setTab] = useState<TabKey>("work");
  const [visited, setVisited] = useState<ReadonlySet<TabKey>>(
    () => new Set<TabKey>(["work"])
  );

  const openTab = (key: TabKey) => {
    setTab(key);
    setVisited((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
  };

  return (
    <div className="min-h-screen bg-page px-6 py-6 text-ink">
      <div className="mx-auto flex max-w-[1800px] flex-col gap-5">
        <header className="flex items-center justify-between">
          <h1 className="text-xl font-bold">인원별 생산현황 조회</h1>
        </header>
        <nav className="flex gap-1 border-b border-line-strong">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => openTab(t.key)}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-bold transition-colors ${
                tab === t.key
                  ? "border-brand text-brand"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {visited.has("work") && (
          <div className={tab === "work" ? undefined : "hidden"}>
            <WorkTab />
          </div>
        )}
        {visited.has("gap") && (
          <div className={tab === "gap" ? undefined : "hidden"}>
            <GapTab />
          </div>
        )}
      </div>
    </div>
  );
}

"use client";
// 품목카테고리 마스터관리 — 부품판매팀 카테고리(ST/A/B/C/D/E) 마스터 + 품목 매핑
// 설계: docs/superpowers/specs/2026-07-07-item-category-whstock-design.md §5.1
import { useCallback, useEffect, useState } from "react";
import { CategoryRow, fetchCategories } from "./_lib/api";
import { MasterTab } from "./_components/MasterTab";
import { MappingTab } from "./_components/MappingTab";

type Tab = "master" | "mapping";

export default function ItemCategoryClient() {
  const [tab, setTab] = useState<Tab>("master");
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try { setCategories(await fetchCategories()); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const TAB_CLS = (active: boolean) =>
    `px-4 h-[30px] text-[13px] font-bold border border-b-0 rounded-t ${
      active ? "bg-white border-[#9db6cf] text-[#1b2430]" : "bg-[#eef2f7] border-transparent text-[#6b7684]"}`;

  return (
    <div className="min-h-screen bg-[#f4f6f9] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-[16px] font-bold text-[#1b2430]">품목카테고리 마스터관리</h1>
        <a
          href="/manual/parts-manual.html"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded border border-[#9db6cf] bg-white px-2.5 h-[26px] text-[12px] font-bold text-[#1e6ad4] hover:bg-[#eef6fd]"
          title="사용 매뉴얼 열기 (새 창)"
        >
          📖 사용 매뉴얼
        </a>
      </div>
      {error && <div className="mb-2 border border-red-300 bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}</div>}
      <div className="flex gap-1">
        <button className={TAB_CLS(tab === "master")} onClick={() => setTab("master")}>카테고리 마스터</button>
        <button className={TAB_CLS(tab === "mapping")} onClick={() => setTab("mapping")}>품목 매핑</button>
      </div>
      <div className="border border-[#9db6cf] bg-white p-3">
        {tab === "master"
          ? <MasterTab categories={categories} onChanged={reload} />
          : <MappingTab categories={categories} onChanged={reload} />}
      </div>
    </div>
  );
}

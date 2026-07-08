"use client";
import { useCallback, useState } from "react";
import { assignItems, CategoryRow, ItemSearchResult, searchItems } from "../_lib/api";
import { BulkUploadModal } from "./BulkUploadModal";

const IN = "h-[26px] rounded-none border border-[#9db6cf] bg-[#eef6fd] px-1.5 text-[12px] outline-none";
const BTN = "h-[26px] border border-[#9db6cf] bg-white px-3 text-[12px] font-bold disabled:opacity-40";
const TH = "border border-[#c9d6e4] bg-[#e9eff6] px-2 py-1 text-[12px] font-bold";
const TD = "border border-[#c9d6e4] px-2 py-1 text-[12px]";

export function MappingTab({ categories, onChanged }: { categories: CategoryRow[]; onChanged: () => void }) {
  const [query, setQuery] = useState("");
  const [filterCat, setFilterCat] = useState(0);
  const [unassigned, setUnassigned] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ItemSearchResult | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [targetCat, setTargetCat] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  const search = useCallback(async (p = 1) => {
    setBusy(true); setMsg(null);
    try {
      const r = await searchItems({ query: query.trim(), categorySeq: filterCat, unassigned, page: p });
      setResult(r); setPage(p); setChecked(new Set());
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }, [query, filterCat, unassigned]);

  const apply = async (categorySeq: number | null) => {
    if (checked.size === 0) { setMsg("품목을 선택하세요"); return; }
    if (categorySeq === 0) { setMsg("지정할 카테고리를 선택하세요"); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await assignItems([...checked].map((itemSeq) => ({ itemSeq, categorySeq })));
      setMsg(`지정 ${r.assigned}건 / 해제 ${r.cleared}건 완료`);
      await search(page); onChanged();
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const toggle = (itemSeq: number) => setChecked((s) => {
    const next = new Set(s);
    if (next.has(itemSeq)) next.delete(itemSeq); else next.add(itemSeq);
    return next;
  });
  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input className={`${IN} w-64`} placeholder="품번/품명/규격" value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") void search(1); }} />
        <select className={IN} value={filterCat} onChange={(e) => setFilterCat(Number(e.target.value))}>
          <option value={0}>카테고리 전체</option>
          {categories.map((c) => <option key={c.categorySeq} value={c.categorySeq}>{c.categoryCode}</option>)}
        </select>
        <label className="flex items-center gap-1 text-[12px]">
          <input type="checkbox" checked={unassigned} onChange={(e) => setUnassigned(e.target.checked)} />미지정만
        </label>
        <button className={BTN} onClick={() => void search(1)} disabled={busy}>조회</button>
        <span className="mx-2 border-l border-[#c9d6e4]" />
        <select className={IN} value={targetCat} onChange={(e) => setTargetCat(Number(e.target.value))}>
          <option value={0}>지정할 카테고리…</option>
          {categories.filter((c) => c.isUse !== "0").map((c) =>
            <option key={c.categorySeq} value={c.categorySeq}>{c.categoryCode}</option>)}
        </select>
        <button className={BTN} onClick={() => void apply(targetCat)} disabled={busy}>지정</button>
        <button className={BTN} onClick={() => void apply(null)} disabled={busy}>해제</button>
        <span className="mx-2 border-l border-[#c9d6e4]" />
        <button className={BTN} onClick={() => setBulkOpen(true)}>엑셀 일괄</button>
        {msg && <span className="text-[12px] text-[#1e6ad4]">{msg}</span>}
      </div>
      <table className="w-full border-collapse">
        <thead><tr>
          <th className={TH}><input type="checkbox"
            checked={!!result && result.rows.length > 0 && checked.size === result.rows.length}
            onChange={(e) => setChecked(e.target.checked ? new Set(result?.rows.map((r) => r.itemSeq) ?? []) : new Set())} /></th>
          <th className={TH}>품번</th><th className={TH}>품명</th><th className={TH}>규격</th>
          <th className={TH}>자산분류</th><th className={TH}>현재 카테고리</th>
        </tr></thead>
        <tbody>
          {(result?.rows ?? []).map((r) => (
            <tr key={r.itemSeq} className={checked.has(r.itemSeq) ? "bg-[#eaf3ff]" : ""}>
              <td className={`${TD} text-center`}>
                <input type="checkbox" checked={checked.has(r.itemSeq)} onChange={() => toggle(r.itemSeq)} /></td>
              <td className={TD}>{r.itemNo}</td><td className={TD}>{r.itemName}</td>
              <td className={TD}>{r.spec}</td><td className={TD}>{r.assetName}</td>
              <td className={`${TD} text-center font-bold`}>{r.categoryCode || "-"}</td>
            </tr>
          ))}
          {result && result.rows.length === 0 &&
            <tr><td colSpan={6} className={`${TD} text-center text-[#9aa4b0]`}>조회 결과 없음</td></tr>}
        </tbody>
      </table>
      {result && (
        <div className="mt-2 flex items-center gap-2 text-[12px]">
          <button className={BTN} onClick={() => void search(page - 1)} disabled={busy || page <= 1}>이전</button>
          <span>{page} / {totalPages} (총 {result.total.toLocaleString()}건)</span>
          <button className={BTN} onClick={() => void search(page + 1)} disabled={busy || page >= totalPages}>다음</button>
        </div>
      )}
      {bulkOpen && <BulkUploadModal onClose={() => setBulkOpen(false)}
        onApplied={() => { setBulkOpen(false); void search(page); onChanged(); }} />}
    </div>
  );
}

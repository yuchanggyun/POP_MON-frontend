"use client";
// 카테고리별 창고재고조회 — FrmLGWHStockList(1491) 웹 재현 + 카테고리 (설계 §5.2)
// '0수량 조회여부'는 ERP와 동일하게 클라이언트측 필터(재고수량 0 행 표시/숨김)
// 조정①: 단위별조회 체크박스는 원본 ERP SP 선재 GROUP BY 버그로 미지원 → disabled + 안내, 파라미터 미전송
// 조정②: 품목중/소분류 콤보는 상위 선택 후에만 지연 로드(무필터 시 중 4273·소 9813 방지)
import { useCallback, useEffect, useState } from "react";
import { fetchCategories, type CategoryRow } from "../item-category/_lib/api";
import {
  ComboRow, StockFilters, StockResult,
  fetchBizUnits, fetchItemAssets, fetchItemClasses, fetchStock, fetchWarehouses, fetchWhKinds,
} from "./_lib/api";
import { StockGrid } from "./_components/StockGrid";
import { SummaryTab } from "./_components/SummaryTab";

const LABEL = "shrink-0 text-[12px] font-bold text-[#c05621]";
const LABEL2 = "shrink-0 text-[12px] font-bold text-[#1b2430]";
const IN = "h-[26px] rounded-none border border-[#9db6cf] bg-[#eef6fd] px-1.5 text-[12px] outline-none disabled:bg-[#eceff3] disabled:text-[#9aa4b0] disabled:cursor-not-allowed";
const BTN = "h-[28px] border border-[#9db6cf] bg-white px-4 text-[13px] font-bold disabled:opacity-40";

const today = () => new Date().toISOString().slice(0, 10);
const DEFAULT: StockFilters = {
  bizUnit: 0, dateFr: "2011-01-01", dateTo: today(), factUnit: 0, whSeq: 0, smWHKind: 0,
  assetSeq: 0, itemName: "", itemNo: "", spec: "", itemClassLSeq: 0, itemClassMSeq: 0,
  itemClassSSeq: 0, qryType: "S", isUnitQry: false, categorySeq: 0,
};

export default function WhStockClient() {
  const [bizUnits, setBizUnits] = useState<ComboRow[]>([]);
  const [whKinds, setWhKinds] = useState<ComboRow[]>([]);
  const [warehouses, setWarehouses] = useState<ComboRow[]>([]);
  const [assets, setAssets] = useState<ComboRow[]>([]);
  const [classesL, setClassesL] = useState<ComboRow[]>([]);
  const [classesM, setClassesM] = useState<ComboRow[]>([]);
  const [classesS, setClassesS] = useState<ComboRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [f, setF] = useState<StockFilters>(DEFAULT);
  const [data, setData] = useState<StockResult | null>(null);
  const [showZero, setShowZero] = useState(true); // 0수량 조회여부 (스크린샷 기본 체크)
  const [tab, setTab] = useState<"detail" | "summary">("detail");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [b, k, a, l, c] = await Promise.all([
          fetchBizUnits(), fetchWhKinds(), fetchItemAssets(), fetchItemClasses("L", 0), fetchCategories(),
        ]);
        setBizUnits(b); setWhKinds(k); setAssets(a); setClassesL(l); setCategories(c);
        const att = b.find((x) => x.name === "ATT");
        if (att) setF((prev) => ({ ...prev, bizUnit: att.seq })); // 스크린샷 기본값
      } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    })();
  }, []);
  useEffect(() => { void fetchWarehouses(f.bizUnit).then(setWarehouses).catch(() => setWarehouses([])); }, [f.bizUnit]);
  // 조정②: 대분류 선택 시에만 중분류 fetch(미선택 시 스킵·초기화). 상위 변경 시 하위 seq 리셋.
  useEffect(() => {
    if (f.itemClassLSeq > 0) {
      void fetchItemClasses("M", f.itemClassLSeq).then(setClassesM).catch(() => setClassesM([]));
    } else {
      setClassesM([]);
    }
    setF((prev) => ({ ...prev, itemClassMSeq: 0, itemClassSSeq: 0 }));
  }, [f.itemClassLSeq]);
  // 조정②: 중분류 선택 시에만 소분류 fetch(미선택 시 스킵·초기화). 상위 변경 시 하위 seq 리셋.
  useEffect(() => {
    if (f.itemClassMSeq > 0) {
      void fetchItemClasses("S", f.itemClassMSeq).then(setClassesS).catch(() => setClassesS([]));
    } else {
      setClassesS([]);
    }
    setF((prev) => ({ ...prev, itemClassSSeq: 0 }));
  }, [f.itemClassMSeq]);

  const query = useCallback(async () => {
    if (f.bizUnit === 0) { setError("사업부문을 선택하세요"); return; }
    setLoading(true); setError(null);
    try { setData(await fetchStock(f)); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); }
  }, [f]);

  const set = <K extends keyof StockFilters>(k: K, v: StockFilters[K]) => setF((prev) => ({ ...prev, [k]: v }));
  const combo = (rows: ComboRow[], value: number, onChange: (v: number) => void, all = "전체", disabled = false) => (
    <select className={IN} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
      <option value={0}>{all}</option>
      {rows.map((r) => <option key={r.seq} value={r.seq}>{r.name}</option>)}
    </select>
  );

  const visibleRows = data ? data.rows.filter((r) => showZero || r.stockQty !== 0) : [];

  return (
    <div className="min-h-screen bg-[#f4f6f9] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-[16px] font-bold">카테고리별 창고재고조회</h1>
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
      <div className="mb-3 border border-[#9db6cf] bg-white p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex items-center gap-1"><span className={LABEL}>사업부문</span>
            {combo(bizUnits, f.bizUnit, (v) => set("bizUnit", v), "선택")}</label>
          <label className="flex items-center gap-1"><span className={LABEL}>조회기간</span>
            <input type="date" className={IN} value={f.dateFr} onChange={(e) => set("dateFr", e.target.value)} />
            <span className="text-[12px]">~</span>
            <input type="date" className={IN} value={f.dateTo} onChange={(e) => set("dateTo", e.target.value)} /></label>
          <label className="flex items-center gap-1"><span className={LABEL2}>창고구분</span>
            {combo(whKinds, f.smWHKind, (v) => set("smWHKind", v))}</label>
          <label className="flex items-center gap-1"><span className={LABEL}>조회기준</span>
            <select className={IN} value={f.qryType} onChange={(e) => set("qryType", e.target.value as "S" | "B")}>
              <option value="S">실재고</option><option value="B">자산재고</option>
            </select></label>
          <label className="flex items-center gap-1"><span className={LABEL2}>창고</span>
            {combo(warehouses, f.whSeq, (v) => set("whSeq", v))}</label>
          <label className="flex items-center gap-1"><span className={LABEL2}>품목자산분류</span>
            {combo(assets, f.assetSeq, (v) => set("assetSeq", v))}</label>
          <label className="flex items-center gap-1"><span className={LABEL2}>품목대분류</span>
            {combo(classesL, f.itemClassLSeq, (v) => set("itemClassLSeq", v))}</label>
          <label className="flex items-center gap-1"><span className={LABEL2}>품목중분류</span>
            {combo(classesM, f.itemClassMSeq, (v) => set("itemClassMSeq", v), "전체", f.itemClassLSeq === 0)}</label>
          <label className="flex items-center gap-1"><span className={LABEL2}>품목소분류</span>
            {combo(classesS, f.itemClassSSeq, (v) => set("itemClassSSeq", v), "전체", f.itemClassMSeq === 0)}</label>
          <label className="flex items-center gap-1"><span className={LABEL2}>품명</span>
            <input className={`${IN} w-36`} value={f.itemName} onChange={(e) => set("itemName", e.target.value)} /></label>
          <label className="flex items-center gap-1"><span className={LABEL2}>품번</span>
            <input className={`${IN} w-40`} value={f.itemNo} onChange={(e) => set("itemNo", e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void query(); }} /></label>
          <label className="flex items-center gap-1"><span className={LABEL2}>규격</span>
            <input className={`${IN} w-32`} value={f.spec} onChange={(e) => set("spec", e.target.value)} /></label>
          <label className="flex items-center gap-1"><span className={LABEL}>카테고리</span>
            <select className={IN} value={f.categorySeq} onChange={(e) => set("categorySeq", Number(e.target.value))}>
              <option value={0}>전체</option>
              <option value={-1}>(미지정)</option>
              {categories.filter((c) => c.isUse !== "0").map((c) =>
                <option key={c.categorySeq} value={c.categorySeq}>{c.categoryCode}</option>)}
            </select></label>
          <label className="flex items-center gap-1 text-[12px]">
            <input type="checkbox" checked={showZero} onChange={(e) => setShowZero(e.target.checked)} />0수량 조회여부</label>
          {/* 조정①: 단위별조회는 원본 ERP SP 선재 GROUP BY 버그로 미지원 → 항상 비활성 */}
          <label className="flex items-center gap-1 text-[12px] text-[#9aa4b0]"
            title="원본 ERP SP(_SLGWHStockListDynamicQuery)의 단위별조회 경로는 선재 GROUP BY 버그로 미지원">
            <input type="checkbox" checked={false} disabled readOnly />단위별조회
            <span className="text-[10px] text-[#b0b8c1]">(원본 ERP 미지원)</span></label>
          <button className={BTN} onClick={() => void query()} disabled={loading}>
            {loading ? "조회중…" : "조회"}</button>
        </div>
      </div>
      {error && <div className="mb-2 border border-red-300 bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}</div>}
      <div className="flex gap-1">
        <button className={`px-4 h-[28px] text-[13px] font-bold border border-b-0 rounded-t ${tab === "detail" ? "bg-white border-[#9db6cf]" : "bg-[#eef2f7] border-transparent text-[#6b7684]"}`}
          onClick={() => setTab("detail")}>상세</button>
        <button className={`px-4 h-[28px] text-[13px] font-bold border border-b-0 rounded-t ${tab === "summary" ? "bg-white border-[#9db6cf]" : "bg-[#eef2f7] border-transparent text-[#6b7684]"}`}
          onClick={() => setTab("summary")}>카테고리 요약</button>
      </div>
      <div className="border border-[#9db6cf] bg-white p-2">
        {tab === "detail"
          ? <StockGrid columns={data?.columns ?? []} rows={visibleRows} queried={data != null} />
          : <SummaryTab summary={data?.summary ?? []} queried={data != null} />}
      </div>
    </div>
  );
}

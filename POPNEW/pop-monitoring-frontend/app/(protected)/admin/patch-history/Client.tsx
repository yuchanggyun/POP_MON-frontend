"use client";
import { useCallback, useEffect, useState } from "react";
import {
  fetchModules, fetchSummary, fetchWorks, fetchItems,
  type ModuleRow, type SummaryRow, type WorkRow, type ItemRow, type WorksFilter,
} from "./_lib/api";
import { exportWorksToXlsx } from "./_lib/excel";

function ymd(d: Date): string { return d.toISOString().slice(0, 10); }
function defaultFrom(): string { const d = new Date(); d.setMonth(d.getMonth() - 6); return ymd(d); }
function defaultTo(): string { const d = new Date(); return ymd(d); }
function fmt(dt: string | null): string { return dt ? dt.replace("T", " ").slice(0, 19) : ""; }

export default function Client() {
  const [from, setFrom] = useState(defaultFrom());
  const [to, setTo] = useState(defaultTo());
  const [moduleName, setModuleName] = useState("");
  const [evdmOnly, setEvdmOnly] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [failOnly, setFailOnly] = useState(false);
  const [groupBy, setGroupBy] = useState<"month" | "module">("month");

  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [works, setWorks] = useState<WorkRow[]>([]);
  const [selected, setSelected] = useState<WorkRow | null>(null);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { fetchModules().then(setModules).catch(() => setModules([])); }, []);

  const load = useCallback(async (gb: "month" | "module" = groupBy) => {
    setLoading(true); setError(null);
    const f: WorksFilter = { from, to, module: moduleName || undefined, evdmOnly, keyword: keyword || undefined, failOnly };
    // to는 종료일 포함 위해 +1일
    const toPlus = ymd(new Date(new Date(to).getTime() + 86400000));
    try {
      const [s, w] = await Promise.all([
        fetchSummary(from, toPlus, gb, evdmOnly),
        fetchWorks({ ...f, to: toPlus }),
      ]);
      setSummary(s); setWorks(w); setSelected(null); setItems([]);
    } catch (e) { setError(e instanceof Error ? e.message : "조회 실패"); }
    finally { setLoading(false); }
  }, [from, to, moduleName, evdmOnly, keyword, failOnly, groupBy]);

  useEffect(() => { void load(); /* 최초 1회 */ }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openItems = useCallback(async (w: WorkRow) => {
    setSelected(w);
    try { setItems(await fetchItems(w.dbPatchSeq, w.dbWorkSeq)); }
    catch { setItems([]); }
  }, []);

  const totalApply = works.reduce((a, w) => a + w.applyCount, 0);
  const totalFail = works.reduce((a, w) => a + w.failCount, 0);

  return (
    <div style={{ padding: 16, fontFamily: "Bahnschrift, system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>패치이력 조회 (개발DB → 운영DB)</h1>

      {/* 필터바 */}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <span>~</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <select value={moduleName} onChange={(e) => setModuleName(e.target.value)}>
          <option value="">전체 분류</option>
          {modules.map((m) => <option key={m.dbPatchSeq} value={m.dbPatchName}>{m.dbPatchName}</option>)}
        </select>
        <input placeholder="화면/작업명 검색" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
        <label><input type="checkbox" checked={evdmOnly} onChange={(e) => setEvdmOnly(e.target.checked)} /> _evdm만</label>
        <label><input type="checkbox" checked={failOnly} onChange={(e) => setFailOnly(e.target.checked)} /> 실패만</label>
        <button onClick={() => void load()} disabled={loading}>{loading ? "조회중…" : "조회"}</button>
        <button onClick={() => exportWorksToXlsx(works)} disabled={!works.length}>엑셀</button>
      </div>

      {error && <div style={{ color: "#c00", marginBottom: 8 }}>⚠ {error}</div>}

      {/* KPI + 요약 */}
      <div style={{ display: "flex", gap: 12, marginBottom: 8 }}>
        <Kpi label="총 반영건수" value={totalApply} />
        <Kpi label="총 실패건수" value={totalFail} danger={totalFail > 0} />
        <Kpi label="작업(배치) 수" value={works.length} />
      </div>
      <div style={{ marginBottom: 8 }}>
        <button onClick={() => { setGroupBy("month"); void load("month"); }} style={{ fontWeight: groupBy === "month" ? 700 : 400 }}>월별</button>
        <button onClick={() => { setGroupBy("module"); void load("module"); }} style={{ fontWeight: groupBy === "module" ? 700 : 400 }}>모듈별</button>
      </div>
      <SummaryBars rows={summary} />

      {/* 작업 목록 */}
      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 12, fontSize: 13 }}>
        <thead><tr style={{ background: "#f3f3f7", textAlign: "left" }}>
          {["종료시각", "분류", "작업번호", "작업명", "반영", "실패", "작업자", "확정"].map((h) => (
            <th key={h} style={{ padding: "6px 8px", borderBottom: "1px solid #ddd" }}>{h}</th>
          ))}
        </tr></thead>
        <tbody>
          {works.map((w) => (
            <tr key={`${w.dbPatchSeq}-${w.dbWorkSeq}`} onClick={() => void openItems(w)}
                style={{ cursor: "pointer", background: w.failCount > 0 ? "#fff4f4" : undefined }}>
              <td style={td}>{fmt(w.endAt)}</td>
              <td style={td}>{w.module}</td>
              <td style={td}>{w.dbWorkSeq}</td>
              <td style={td}>{w.workName}</td>
              <td style={{ ...td, textAlign: "right" }}>{w.applyCount}</td>
              <td style={{ ...td, textAlign: "right", color: w.failCount > 0 ? "#c00" : undefined }}>{w.failCount}</td>
              <td style={td}>{w.userName}</td>
              <td style={td}>{w.isConfirm === "1" ? "확정" : ""}</td>
            </tr>
          ))}
          {!works.length && !loading && <tr><td colSpan={8} style={{ ...td, textAlign: "center", color: "#888" }}>데이터 없음</td></tr>}
        </tbody>
      </table>

      {/* 상세 모달 */}
      {selected && (
        <div onClick={() => setSelected(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.4)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", padding: 16, borderRadius: 8, maxWidth: "90vw", maxHeight: "85vh", overflow: "auto", minWidth: 720 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <b>[{selected.dbWorkSeq}] {selected.workName}</b>
              <button onClick={() => setSelected(null)}>닫기</button>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead><tr style={{ background: "#f3f3f7", textAlign: "left" }}>
                {["순번", "패치내역", "보내는DB", "받는DB", "결과", "작업자", "작업일시"].map((h) => (
                  <th key={h} style={{ padding: "4px 6px", borderBottom: "1px solid #ddd" }}>{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.seq}>
                    <td style={td}>{it.seq}</td>
                    <td style={td}>{it.patchList}</td>
                    <td style={td}>{it.fromDb}</td>
                    <td style={td}>{it.toDb}</td>
                    <td style={{ ...td, color: it.result === "실패" ? "#c00" : "#177245" }}>{it.result}</td>
                    <td style={td}>{it.userName}</td>
                    <td style={td}>{fmt(it.lastDateTime)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const td: React.CSSProperties = { padding: "5px 8px", borderBottom: "1px solid #eee", whiteSpace: "nowrap" };

function Kpi({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div style={{ border: "1px solid #e5e5ea", borderRadius: 8, padding: "8px 14px", minWidth: 120 }}>
      <div style={{ fontSize: 11, color: "#888" }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: danger ? "#c00" : "#222" }}>{value.toLocaleString()}</div>
    </div>
  );
}

function SummaryBars({ rows }: { rows: SummaryRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.applyCount));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      {rows.map((r) => (
        <div key={r.bucket} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
          <span style={{ width: 140, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.bucket}</span>
          <div style={{ flex: 1, background: "#f0f0f5", borderRadius: 4 }}>
            <div style={{ width: `${(r.applyCount / max) * 100}%`, background: "#4f46e5", height: 14, borderRadius: 4 }} />
          </div>
          <span style={{ width: 120, textAlign: "right" }}>{r.applyCount.toLocaleString()}건 {r.failCount > 0 && <b style={{ color: "#c00" }}>(실패 {r.failCount})</b>}</span>
        </div>
      ))}
      {!rows.length && <span style={{ color: "#888", fontSize: 12 }}>요약 데이터 없음</span>}
    </div>
  );
}

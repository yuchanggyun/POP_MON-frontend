"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/plan-result.json";
import { MessageDialog, DialogState } from "../../work-entry/_components/MessageDialog";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { getJson, getObject, postRaw } from "../../_meta-crud/api";
import { LookupRow, ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import { withResultRowKey, blankMergedDisplay, buildShiftAllPayload, withSelectColumn, Lookups } from "./behaviors";

const screen = config as unknown as ScreenConfig;
const DIALOG_TITLE = "POP 공정계획결과조회";
const API = "/api/pop/plan/result";

type Row = Record<string, unknown>;

const anyRow = z.record(z.string(), z.unknown());
const lookupRow = z.object({ seq: z.number(), name: z.string() });
const templateLookupRow = lookupRow.extend({ itemClassSeq: z.number() });
const lookupsSchema = z.object({
  factUnits: z.array(lookupRow),
  templates: z.array(templateLookupRow),
  procTypes: z.array(lookupRow),
});

// shift-all 응답 { ok, result }(단일 체인, 화면9 선례와 동일 shape).
const saveResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({ ok: z.boolean(), result: z.any().nullable() }).nullable(),
});
async function postShiftAll(rows: Row[]) {
  const raw = await postRaw(`${API}/shift-all`, { rows });
  return saveResponseSchema.parse(raw).data ?? { ok: false, result: null };
}

/** WriteChainResult rows에서 거부행(Status!=0)의 Result/Message 표면화(화면9 선례 복제). */
function extractServerMessage(result: unknown): string {
  const rows = (result as { rows?: Row[] } | null)?.rows ?? [];
  const bad = rows.find((r) => Number(r.Status ?? 0) !== 0);
  return String(bad?.Result ?? bad?.Message ?? "처리 거부(원인 불명)");
}

function pad2(n: number): string { return String(n).padStart(2, "0"); }
function toISO(d: Date): string { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function isoToYmd(s: string): string { return s.replace(/-/g, ""); }

// ifDate(UMinor 2000282) — SP WHERE는 이 두 값 외엔 전체가 거짓(recon §6). 빈값 선택지 없음, 기본=시작일자.
const IF_DATE_OPTIONS: { value: string; label: string }[] = [
  { value: "2000282001", label: "시작일자" },
  { value: "2000282002", label: "종료일자" },
];

export default function Client() {
  const g0 = screen.grids[0]; // SSNew
  // 검색폼 7필드(config 8 중 PoPProcSeq는 죽은 배선 — 제외). ifDate(period)는 SearchBar가 자체 필터링해
  // 렌더하지 않으므로 아래에서 Client가 직접 드롭다운으로 렌더한다.
  const searchControls = useMemo(() => screen.searchControls.filter((c) => c.dataField !== "PoPProcSeq"), []);
  const columns = useMemo(() => withSelectColumn(g0.columns), [g0]);

  const grid = useCrudGrid("_rowKey");

  const [search, setSearch] = useState<Record<string, string>>(() => {
    const t = new Date();
    return {
      FactUnitName: "", TemplateName: "", ProcTypeName: "", ProdPlanNo: "",
      SrtDate: toISO(t), EndDate: toISO(new Date(t.getTime() + 7 * 86400000)), // 기본 오늘~+7일(결정 재사용)
      ifDate: "2000282001",
    };
  });
  const [lk, setLk] = useState<Lookups>({ factUnits: [], templates: [], procTypes: [] });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [shiftDays, setShiftDays] = useState("");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [busy, setBusy] = useState(false); // ★더블서브밋 가드(I3) — 일정변경 write 재진입 차단

  useEffect(() => {
    getObject<Lookups>(`${API}/lookups`, lookupsSchema as unknown as z.ZodType<Lookups>)
      .then(setLk)
      .catch((e: Error) => setDialog({ title: DIALOG_TITLE, message: `콤보 로드 실패: ${e.message}` }));
  }, []);

  const comboItems = useMemo<Record<number, LookupRow[]>>(() => ({
    60001: lk.factUnits,     // 검색폼 생산사업장
    2000141: lk.templates,   // 검색폼 공정템플릿
    2000139: lk.procTypes,   // 검색폼 공정흐름유형
  }), [lk]);

  // 조회 — 7파라미터. 키 생성(withResultRowKey, 원본값 기준) 후 MergeColumns 표시 blank(순서 고정, 델타#5).
  const queryList = async () => {
    try {
      const qs = new URLSearchParams({
        prodPlanNo: search.ProdPlanNo || "",
        factUnit: String(Number(search.FactUnitName) || 0),
        templateSeq: String(Number(search.TemplateName) || 0),
        srtDate: isoToYmd(search.SrtDate),
        endDate: isoToYmd(search.EndDate),
        procTypeSeq: String(Number(search.ProcTypeName) || 0),
        ifDate: search.ifDate || "2000282001",
      });
      const data = (await getJson(`${API}/list?${qs}`, anyRow)) as Row[];
      grid.load(blankMergedDisplay(withResultRowKey(data)));
      setSelectedKey(null);
    } catch (e) {
      setDialog({ title: DIALOG_TITLE, message: `조회 실패: ${(e as Error).message}` });
    }
  };

  // Select 열만 단순 토글(화면9 mtd17식 연쇄체크는 이 화면 원본에 없음 — 미적용, 델타#7).
  const onCellChange = (key: string, field: string, value: unknown) => {
    if (field !== "Select") return; // 나머지 컬럼은 isCellLocked로 이미 편집 불가(방어적 가드)
    grid.updateCell(key, field, value);
  };

  const checkedRows = useMemo(
    () => grid.rows.filter((r) => r.data.Select === true || r.data.Select === 1 || String(r.data.Select) === "1").map((r) => r.data),
    [grid.rows],
  );

  // 일정변경(계획단위) — buildShiftAllPayload가 dedupe+검증+strip 내장. 성공 시 재조회(mtd6_exec5 재현).
  const doShiftAll = async () => {
    const { rows, error } = buildShiftAllPayload(checkedRows, Number(shiftDays) || 0);
    if (error) { setDialog({ title: DIALOG_TITLE, message: error }); return; }
    if (rows.length === 0) { setDialog({ title: DIALOG_TITLE, message: "선택된 계획이 없습니다" }); return; }
    const runShiftAll = async () => {
      if (busy) return; // ★더블서브밋 가드(I3) — 확인 다이얼로그 onYes 경유도 여기를 통과하므로 커버됨
      setBusy(true);
      try {
        const res = await postShiftAll(rows);
        if (!res.ok) { setDialog({ title: DIALOG_TITLE, message: extractServerMessage(res.result) }); return; }
        setDialog({ title: DIALOG_TITLE, message: "일정이 변경되었습니다." });
        await queryList();
      } catch (e) {
        setDialog({ title: DIALOG_TITLE, message: `일정변경 실패: ${(e as Error).message}` });
      } finally {
        setBusy(false);
      }
    };
    setDialog({
      title: DIALOG_TITLE, message: `계획 ${rows.length}건의 일정을 이동합니다`,
      confirm: true, onYes: () => void runShiftAll(),
    });
  };

  // 전행 즉시편집(Select 셀만 활성 — isCellLocked가 나머지 잠금).
  const rowsForGrid = useMemo(() => grid.rows.map((r) => ({ ...r, editing: true })), [grid.rows]);

  return (
    <main className="mx-auto flex max-w-[1700px] flex-col gap-4 p-6">
      <h1 className="text-[19px] font-bold">{screen.caption.replace("_evdm", "")}</h1>
      <div className="flex flex-wrap items-end gap-4">
        <SearchBar
          controls={searchControls}
          values={search}
          onChange={(field, v) => setSearch((p) => ({ ...p, [field]: v }))}
          comboItems={comboItems}
          onSubmit={() => void queryList()}
        />
        {/* ifDate 드롭다운 — SearchBar가 widget="period"를 자체 필터링해 렌더하지 않으므로 Client 자체 렌더(델타#4). */}
        <label className="flex flex-col gap-1">
          <span className="pmx-label">기준일조건</span>
          <select
            className="pmx-control h-8 w-[110px]"
            value={search.ifDate}
            onChange={(e) => setSearch((p) => ({ ...p, ifDate: e.target.value }))}
          >
            {IF_DATE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
      </div>
      <section>
        <div className="flex items-center justify-between">
          <h2 className="pmx-section">공정계획결과 (조회전용 · 체크 → 일정변경)</h2>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 text-[13px]">
              일정미루기(일)
              <input
                type="number"
                className="pmx-control h-8 w-20"
                value={shiftDays}
                onChange={(e) => setShiftDays(e.target.value)}
              />
            </label>
            <button type="button" disabled={busy || checkedRows.length === 0} onClick={() => void doShiftAll()} className="h-8 rounded border px-3 text-sm disabled:opacity-40">일정변경</button>
          </div>
        </div>
        <EditableGrid columns={columns}
          rows={rowsForGrid} selectedKey={selectedKey} onSelect={setSelectedKey}
          onRowDoubleClick={() => undefined} onCellChange={onCellChange} comboItems={comboItems}
          isCellLocked={(row, col) => col.dataField !== "Select"} />
      </section>
      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </main>
  );
}

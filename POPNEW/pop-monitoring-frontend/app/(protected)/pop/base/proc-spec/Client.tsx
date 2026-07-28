"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/base-proc-spec.json";
import { MessageDialog, DialogState } from "../../work-entry/_components/MessageDialog";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { apiBase, getJson, getObject } from "../../_meta-crud/api";
import { LookupRow, ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import {
  withRowKey, groupHeaderKeys, stampProcTypeKeys, stampItemKeys,
  applyDetailCellChange, SPEC_DETAIL_CODEHELP, Lookups, SpecDetail,
} from "./behaviors";

const screen = config as unknown as ScreenConfig;
const DIALOG_TITLE = "POP 제품/공정 사양관리";
const anyRow = z.record(z.string(), z.unknown());
const lookupRow = z.object({ seq: z.number(), name: z.string() });
const lookupsSchema = z.object({ templates: z.array(lookupRow), bizUnits: z.array(lookupRow) });
const specDetailSchema = z.object({
  SpecSerl: z.number(), ControlNo: z.string().nullable().optional(),
  SpecDetailName: z.string().nullable().optional(), SpecDetailNameK: z.string().nullable().optional(),
});
const saveResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({ ok: z.boolean(), result: z.any().nullable() }).nullable(),
});

async function postSave(body: unknown) {
  const res = await fetch(`${apiBase()}/api/pop/base/proc-spec/save`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const raw: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (raw as { message?: string; error?: { message?: string } } | null)?.error?.message
      ?? (raw as { message?: string } | null)?.message ?? `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return saveResponseSchema.parse(raw).data ?? { ok: false, result: null };
}

export default function Client() {
  const [g0, g1, g2] = [screen.grids[0], screen.grids[1], screen.grids[2]]; // SSNew/SSNew2/SSNew3
  const detailColumns = useMemo(
    () => g2.columns.map((c) => (SPEC_DETAIL_CODEHELP[c.dataField] ? { ...c, seqField: SPEC_DETAIL_CODEHELP[c.dataField].seqField } : c)),
    [g2],
  );

  // 키필드=TemplateSeq(SpecSeq 아님): 목록이 Evdm_TPDSpecM×EVDM_TPDPOPTemplate 조인이라
  // SpecSeq는 반복(fan-out)될 수 있으나 TemplateSeq는 리스트행마다 유일 — 드릴 판별자.
  const master = useCrudGrid("TemplateSeq"); // SSNew — 읽기전용(사양그룹)
  const procType = useCrudGrid("_rowKey");   // SSNew2 — 읽기전용(공정흐름). procTypes에 withRowKey.
  const detail = useCrudGrid("_rowKey");     // SSNew3 — 편집대상. withRowKey.

  // 검색폼 codehelp 컬럼의 config dataField는 "TemplateName"/"BizUnitName"(SearchSelect가 seq를
  // 그대로 이 키로 왕복시킴 — engine 계약, location/Client.tsx 선례와 동일). TemplateSeq/BizUnit이
  // 아니라 이 두 키로 검색 state를 관리해야 실제로 채워진다.
  const [search, setSearch] = useState<Record<string, string>>({ TemplateName: "", BizUnitName: "" });
  const [lk, setLk] = useState<Lookups>({ templates: [], bizUnits: [] });
  const [specDetail, setSpecDetail] = useState<SpecDetail[]>([]);
  const [masterSel, setMasterSel] = useState<string | null>(null);
  const [procSel, setProcSel] = useState<string | null>(null);
  const [detailSel, setDetailSel] = useState<string | null>(null);
  const [itemsLoaded, setItemsLoaded] = useState(false); // SSNew3 드릴 완료 = 저장 가능
  const [dialog, setDialog] = useState<DialogState | null>(null);

  const comboItems = useMemo<Record<number, LookupRow[]>>(() => ({
    2000141: lk.templates,   // 검색폼 TemplateName
    10003: lk.bizUnits,      // 검색폼 BizUnitName
    2000144: specDetail.map((d) => ({ seq: d.SpecSerl, name: d.SpecDetailNameK })), // SSNew3 코드헬프
  }), [lk, specDetail]);

  useEffect(() => {
    getObject<Lookups>("/api/pop/base/proc-spec/lookups", lookupsSchema as unknown as z.ZodType<Lookups>)
      .then(setLk)
      .catch((e: Error) => setDialog({ title: DIALOG_TITLE, message: `콤보 로드 실패: ${e.message}` }));
  }, []);

  // 조회(SSNew) — TemplateSeq/BizUnit optional.
  const queryList = async () => {
    try {
      const qs = new URLSearchParams({
        templateSeq: String(Number(search.TemplateName) || 0),
        bizUnit: String(Number(search.BizUnitName) || 0),
      });
      const data = await getJson(`/api/pop/base/proc-spec/list?${qs}`, anyRow);
      master.load(data as Record<string, unknown>[]);
      procType.load([]); detail.load([]); setItemsLoaded(false);
      setMasterSel(null); setProcSel(null); setDetailSel(null);
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `조회 실패: ${(e as Error).message}` }); }
  };

  // SSNew 더블클릭 → SSNew2 드릴(SpecSeq/BizUnit 스탬프). [mtd13]
  const onMasterDblClick = async (key: string) => {
    const row = master.rows.find((r) => r.key === key); if (!row) return;
    setMasterSel(key);
    const templateSeq = Number(row.data.TemplateSeq) || 0;
    try {
      const data = await getJson(`/api/pop/base/proc-spec/proc-types?templateSeq=${templateSeq}`, anyRow);
      const stamped = stampProcTypeKeys(data as Record<string, unknown>[], { SpecSeq: row.data.SpecSeq, BizUnit: row.data.BizUnit });
      procType.load(withRowKey(stamped));
      detail.load([]); setItemsLoaded(false); setDetailSel(null); setProcSel(null);
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `공정흐름 조회 실패: ${(e as Error).message}` }); }
  };

  // SSNew2 더블클릭 → SSNew3 드릴(6키 스탬프) + 코드헬프 소스 로드(SpecSeq). [mtd17]
  const onProcDblClick = async (key: string) => {
    const row = procType.rows.find((r) => r.key === key); if (!row) return;
    if (Number(row.data.ProcTypeSeq ?? 0) <= 0) return; // 그룹헤더 드릴 불가
    setProcSel(key);
    const templateSeq = Number(row.data.TemplateSeq) || 0;
    const procTypeSeq = Number(row.data.ProcTypeSeq) || 0;
    const specSeq = Number(row.data.SpecSeq) || 0;
    try {
      const [items, sd] = await Promise.all([
        getJson(`/api/pop/base/proc-spec/items?templateSeq=${templateSeq}&procTypeSeq=${procTypeSeq}`, anyRow),
        getJson(`/api/pop/base/proc-spec/spec-detail?specSeq=${specSeq}`, specDetailSchema),
      ]);
      const stamped = stampItemKeys(items as Record<string, unknown>[], {
        BizUnit: row.data.BizUnit, SpecSeq: row.data.SpecSeq, TemplateSeq: row.data.TemplateSeq,
        ProcTypeSeq: row.data.ProcTypeSeq, ProcTypeName: row.data.ProcTypeName, MINDATE: row.data.MINDATE,
      });
      detail.load(withRowKey(stamped));
      setSpecDetail((sd as SpecDetail[]).map((d) => ({ SpecSerl: Number(d.SpecSerl), ControlNo: String(d.ControlNo ?? ""), SpecDetailName: String(d.SpecDetailName ?? ""), SpecDetailNameK: String(d.SpecDetailNameK ?? "") })));
      setItemsLoaded(true); setDetailSel(null);
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `사양세부 조회 실패: ${(e as Error).message}` }); }
  };

  // 편집규칙: 기존행(state='')은 ControlNo/SpecDetailName/SpecDetailNameK readOnly, 신규행(A)만 전컬럼.
  // → EditableGrid는 col.readOnly + row.editing로 판단. 기존행은 editing=true지만 컬럼별 readOnly를
  //   동적 파생(신규행만 편집 컬럼 개방). 렌더 레이어에서 컬럼 배열을 행 상태별로 만들 수 없으므로,
  //   detailColumns를 "신규행 컬럼셋"과 "기존행 컬럼셋(ControlNo/명칭 readOnly)" 2벌로 만들고,
  //   그리드를 신규/기존 분리 렌더하는 대신, onCellChange에서 기존행의 잠금 컬럼 변경을 무시한다.
  const LOCKED_ON_EXISTING = new Set(["ControlNo", "SpecDetailName", "SpecDetailNameK"]);
  const onDetailCellChange = (key: string, field: string, value: unknown) => {
    const r = detail.rows.find((x) => x.key === key);
    if (r && r.state !== "A" && LOCKED_ON_EXISTING.has(field)) return; // 기존행 잠금 컬럼(원본 부분UPDATE)
    detail.updateCell(key, field, value, (d, f, v) => applyDetailCellChange(d, f, v, specDetail));
  };

  const addDetailRow = () => {
    if (!itemsLoaded || !procSel) return;
    const p = procType.rows.find((r) => r.key === procSel); if (!p) return;
    detail.addRow({
      TemplateSeq: p.data.TemplateSeq, ProcTypeSeq: p.data.ProcTypeSeq, SpecSeq: p.data.SpecSeq,
      BizUnit: p.data.BizUnit, ProcTypeName: p.data.ProcTypeName, MINDATE: p.data.MINDATE ?? "",
      SpecSerl: 0, ControlNo: "0", SpecDetailName: "", SpecDetailNameK: "", CHK_YN: "0", Remark: "",
    });
  };

  const onDeleteRow = () => {
    if (!detailSel) return;
    setDialog({
      title: DIALOG_TITLE, message: "선택한 사양행을 삭제합니다. 계속하시겠습니까?", confirm: true,
      onYes: () => detail.toggleDelete(detailSel),
    });
  };

  const buildPayload = () =>
    detail.dirtyRows
      .filter((r) => Number(r.data.ProcTypeSeq ?? 0) > 0)
      .filter((r) => r.state === "D" || (String(r.data.ControlNo ?? "").trim() !== "0" && Number(r.data.SpecSerl ?? 0) > 0))
      .map((r) => ({
        WorkingTag: r.state === "D" ? "D" : r.state === "A" ? "A" : "U",
        TemplateSeq: Number(r.data.TemplateSeq ?? 0), ProcTypeSeq: Number(r.data.ProcTypeSeq ?? 0),
        SpecSeq: Number(r.data.SpecSeq ?? 0), SpecSerl: Number(r.data.SpecSerl ?? 0),
        BizUnit: Number(r.data.BizUnit ?? 0), ControlNo: String(r.data.ControlNo ?? ""),
        MINDATE: String(r.data.MINDATE ?? r.data.MinDate ?? ""), ProcTypeName: String(r.data.ProcTypeName ?? ""),
        SpecDetailName: String(r.data.SpecDetailName ?? ""), SpecDetailNameK: String(r.data.SpecDetailNameK ?? ""),
        CHK_YN: String(r.data.CHK_YN ?? "0"), Remark: String(r.data.Remark ?? ""),
      }));

  const doSave = async () => {
    const rows = buildPayload();
    if (rows.length === 0) { setDialog({ title: DIALOG_TITLE, message: "변경사항이 없습니다." }); return; }
    try {
      const res = await postSave({ rows });
      if (!res.ok) { setDialog({ title: DIALOG_TITLE, message: "저장 거부(서버)" }); return; }
      setDialog({ title: DIALOG_TITLE, message: "저장되었습니다." });
      if (procSel) await onProcDblClick(procSel); // 저장 후 재조회 [mtd15_exec5]
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `저장 실패: ${(e as Error).message}` }); }
  };

  const dirtyCount = buildPayload().length;
  const detailRowsForGrid = useMemo(() => {
    return detail.rows.map((r) => ({ ...r, editing: true })); // 즉시편집; 잠금은 onCellChange가 가드
  }, [detail.rows]);
  const procRowsForGrid = useMemo(() => {
    const hk = new Set(groupHeaderKeys(procType.rows));
    return procType.rows.map((r) => ({ ...r, editing: false, _isHeader: hk.has(r.key) }));
  }, [procType.rows]);

  return (
    <main className="mx-auto flex max-w-[1700px] flex-col gap-4 p-6">
      <h1 className="text-[19px] font-bold">{screen.caption.replace("_evdm", "")}</h1>
      <SearchBar
        controls={screen.searchControls}
        values={search}
        onChange={(field, v) => setSearch((p) => ({ ...p, [field]: v }))}
        comboItems={comboItems}
        onSubmit={queryList}
      />
      <div className="flex flex-col gap-4">
        <section>
          <h2 className="pmx-section">사양그룹 (더블클릭 → 공정흐름)</h2>
          <EditableGrid columns={g0.columns}
            rows={master.rows} selectedKey={masterSel} onSelect={setMasterSel}
            onRowDoubleClick={(k) => void onMasterDblClick(k)} onCellChange={() => undefined} comboItems={comboItems} />
        </section>
        <section>
          <h2 className="pmx-section">공정흐름 (더블클릭 → 사양세부)</h2>
          <EditableGrid columns={g1.columns}
            rows={procRowsForGrid} selectedKey={procSel} onSelect={setProcSel}
            onRowDoubleClick={(k) => void onProcDblClick(k)} onCellChange={() => undefined} comboItems={comboItems} />
        </section>
        <section>
          <div className="flex items-center justify-between">
            <h2 className="pmx-section">제품/공정 사양선택 (편집)</h2>
            <div className="flex gap-2">
              <button type="button" disabled={!itemsLoaded} onClick={addDetailRow} className="h-8 rounded border px-3 text-sm disabled:opacity-40">행추가</button>
              <button type="button" disabled={!detailSel} onClick={onDeleteRow} className="h-8 rounded border px-3 text-sm disabled:opacity-40">삭제</button>
              <button type="button" disabled={dirtyCount === 0} onClick={() => void doSave()} className="h-8 rounded bg-emerald-600 px-4 text-sm text-white disabled:opacity-40">저장{dirtyCount > 0 ? ` (${dirtyCount})` : ""}</button>
            </div>
          </div>
          <EditableGrid columns={detailColumns}
            rows={detailRowsForGrid} selectedKey={detailSel} onSelect={setDetailSel}
            onRowDoubleClick={() => undefined} onCellChange={onDetailCellChange} comboItems={comboItems}
            isCellLocked={(row, col) => row.state !== "A" && LOCKED_ON_EXISTING.has(col.dataField)} />
        </section>
      </div>
      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </main>
  );
}

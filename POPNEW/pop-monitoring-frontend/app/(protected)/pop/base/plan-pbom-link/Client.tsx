"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/base-plan-pbom-link.json";
import { MessageDialog, DialogState } from "../../work-entry/_components/MessageDialog";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { getJson, getObject, postRaw } from "../../_meta-crud/api";
import { LookupRow, ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import {
  withRowKey, groupHeaderKeys, stampItemKeys,
  applyDetailCellChange, PROCTYPE_CODEHELP, Lookups,
} from "./behaviors";

const screen = config as unknown as ScreenConfig;
const DIALOG_TITLE = "POP 생산계획PBOM/공정 연결관리";
const anyRow = z.record(z.string(), z.unknown());
const lookupRow = z.object({ seq: z.number(), name: z.string() });
const lookupsSchema = z.object({
  templates: z.array(lookupRow), bizUnits: z.array(lookupRow), procTypeMaster: z.array(lookupRow),
});
const saveResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({ ok: z.boolean(), result: z.any().nullable() }).nullable(),
});

// 전송은 엔진 postRaw에 위임(credentials:"include" 단일 소스). 화면7 선례와 동일 계약.
async function postSave(body: unknown) {
  const raw = await postRaw("/api/pop/base/plan-pbom-link/save", body);
  return saveResponseSchema.parse(raw).data ?? { ok: false, result: null };
}

export default function Client() {
  const [g0, g1, g2] = [screen.grids[0], screen.grids[1], screen.grids[2]]; // SSNew/SSNew2/SSNew3
  const detailColumns = useMemo(
    () => g2.columns.map((c) => (PROCTYPE_CODEHELP[c.dataField] ? { ...c, seqField: PROCTYPE_CODEHELP[c.dataField].seqField } : c)),
    [g2],
  );

  const master = useCrudGrid("TemplateSeq"); // SSNew — 읽기전용(PBOM 템플릿)
  const procType = useCrudGrid("_rowKey");   // SSNew2 — 읽기전용(POP공정흐름). procTypes에 withRowKey.
  const detail = useCrudGrid("_rowKey");     // SSNew3 — 편집대상(연결공정). withRowKey.

  // 검색폼 codehelp 컬럼의 config dataField는 "TemplateName"/"BizUnitName"(SearchSelect가 seq를
  // 그대로 이 키로 왕복시킴 — 화면7 SEARCH remap 선례와 동일 engine 계약).
  const [search, setSearch] = useState<Record<string, string>>({ TemplateName: "", BizUnitName: "" });
  const [lk, setLk] = useState<Lookups>({ templates: [], bizUnits: [], procTypeMaster: [] });
  const [masterSel, setMasterSel] = useState<string | null>(null);
  const [procSel, setProcSel] = useState<string | null>(null);
  const [detailSel, setDetailSel] = useState<string | null>(null);
  const [itemsLoaded, setItemsLoaded] = useState(false); // SSNew3 드릴 완료 = 저장 가능
  const [dialog, setDialog] = useState<DialogState | null>(null);

  const comboItems = useMemo<Record<number, LookupRow[]>>(() => ({
    2000141: lk.templates,      // 검색폼 TemplateName
    10003: lk.bizUnits,         // 검색폼 BizUnitName
    2000167: lk.procTypeMaster, // SSNew3 ProcTypeName 코드헬프(_TPDProcType 전체, 파라미터 없음)
  }), [lk]);

  useEffect(() => {
    getObject<Lookups>("/api/pop/base/plan-pbom-link/lookups", lookupsSchema as unknown as z.ZodType<Lookups>)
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
      const data = await getJson(`/api/pop/base/plan-pbom-link/list?${qs}`, anyRow);
      master.load(data as Record<string, unknown>[]);
      procType.load([]); detail.load([]); setItemsLoaded(false);
      setMasterSel(null); setProcSel(null); setDetailSel(null);
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `조회 실패: ${(e as Error).message}` }); }
  };

  // SSNew 더블클릭 → SSNew2 드릴(TemplateSeq만). 부모 스탬프 불요 — SSNew2가 자체 POPProcType 트리.
  const onMasterDblClick = async (key: string) => {
    const row = master.rows.find((r) => r.key === key); if (!row) return;
    setMasterSel(key);
    const templateSeq = Number(row.data.TemplateSeq) || 0;
    try {
      const data = await getJson(`/api/pop/base/plan-pbom-link/proc-types?templateSeq=${templateSeq}`, anyRow);
      procType.load(withRowKey(data as Record<string, unknown>[]));
      detail.load([]); setItemsLoaded(false); setDetailSel(null); setProcSel(null);
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `공정흐름 조회 실패: ${(e as Error).message}` }); }
  };

  // SSNew2 더블클릭 → SSNew3 드릴(4키 스탬프). [mtd17_exec7 포팅]
  // ★ SSNew2(evdm_SPDPOPProcTypeSpecQuery, 화면7 공유 SP) 원본 필드명은 ProcTypeSeq/ProcTypeName —
  //   POPProcTypeSeq라는 필드가 SSNew2 자체엔 없다(config·recon·원본 Lua 3중 확인: mtd17_exec7이
  //   SSNew2.'ProcTypeSeq'를 읽어 SSNew3.'POPProcTypeSeq'에 SetText). 그래서 스탬프 소스는
  //   row.data.ProcTypeSeq/ProcTypeName(선택행의 "자기 자신" 필드)이지, 존재하지 않는
  //   row.data.POPProcTypeSeq가 아니다.
  const onProcDblClick = async (key: string) => {
    const row = procType.rows.find((r) => r.key === key); if (!row) return;
    const popProcTypeSeq = Number(row.data.ProcTypeSeq ?? 0);
    if (popProcTypeSeq <= 0) return; // 그룹헤더 드릴 불가
    setProcSel(key);
    const templateSeq = Number(row.data.TemplateSeq) || 0;
    try {
      const items = await getJson(`/api/pop/base/plan-pbom-link/items?templateSeq=${templateSeq}&popProcTypeSeq=${popProcTypeSeq}`, anyRow);
      const stamped = stampItemKeys(items as Record<string, unknown>[], {
        CompanySeq: 1, TemplateSeq: templateSeq,
        POPProcTypeSeq: popProcTypeSeq, POPProcTypeName: row.data.ProcTypeName,
      });
      detail.load(withRowKey(stamped));
      setItemsLoaded(true); setDetailSel(null);
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `연결공정 조회 실패: ${(e as Error).message}` }); }
  };

  // 편집규칙: 저장 SP의 UPDATE가 (CompanySeq,TemplateSeq,POPProcTypeSeq) 조인이며 ProcTypeSeq를
  // 제외한다(T6 검증) — 기존행의 ProcType을 바꾸면 동일 그룹의 다른 행까지 한 ProcTypeSeq로
  // 붕괴된다. 그래서 기존행(state!=='A')은 ProcTypeName 편집을 금지하고, 변경은 삭제+행추가로만
  // 허용한다(신규행 UPDATE 경로 자체를 제거). 화면7의 LOCKED_ON_EXISTING 선례와 동일 가드 shape.
  // [최종리뷰 F1] POPProcTypeName은 부모(SSNew2)에서 스탬프되는 표시전용 필드 — 기존행뿐 아니라
  // 어떤 행에서도 사용자 편집 대상이 아니다. ProcTypeName과 동일하게 기존행 잠금에 포함해
  // buildPayload의 'U' WorkingTag 생성 경로를 원천 차단한다.
  const LOCKED_ON_EXISTING = new Set(["ProcTypeName", "POPProcTypeName"]);
  const onDetailCellChange = (key: string, field: string, value: unknown) => {
    const r = detail.rows.find((x) => x.key === key);
    if (r && r.state !== "A" && LOCKED_ON_EXISTING.has(field)) return; // 기존행 잠금(SP UPDATE 다행 붕괴 방지)
    detail.updateCell(key, field, value, (d, f, v) => applyDetailCellChange(d, f, v, lk.procTypeMaster));
  };

  const addDetailRow = () => {
    if (!itemsLoaded || !procSel) return;
    const p = procType.rows.find((r) => r.key === procSel); if (!p) return;
    detail.addRow({
      CompanySeq: 1, TemplateSeq: p.data.TemplateSeq,
      POPProcTypeSeq: p.data.ProcTypeSeq, POPProcTypeName: p.data.ProcTypeName,
      ProcTypeSeq: 0, ProcTypeName: "",
    });
  };

  const onDeleteRow = () => {
    if (!detailSel) return;
    setDialog({
      title: DIALOG_TITLE, message: "선택한 연결공정을 삭제합니다. 계속하시겠습니까?", confirm: true,
      onYes: () => detail.toggleDelete(detailSel),
    });
  };

  const buildPayload = () =>
    detail.dirtyRows
      .filter((r) => Number(r.data.ProcTypeSeq ?? 0) > 0)
      .map((r) => ({
        WorkingTag: r.state === "D" ? "D" : r.state === "A" ? "A" : "U",
        CompanySeq: 1,
        TemplateSeq: Number(r.data.TemplateSeq ?? 0),
        POPProcTypeSeq: Number(r.data.POPProcTypeSeq ?? 0),
        POPProcTypeName: String(r.data.POPProcTypeName ?? ""),
        ProcTypeSeq: Number(r.data.ProcTypeSeq ?? 0),
        ProcTypeName: String(r.data.ProcTypeName ?? ""),
      }));

  const doSave = async () => {
    const rows = buildPayload();
    if (rows.length === 0) { setDialog({ title: DIALOG_TITLE, message: "변경사항이 없습니다." }); return; }
    try {
      const res = await postSave({ rows });
      if (!res.ok) { setDialog({ title: DIALOG_TITLE, message: "저장 거부(서버)" }); return; }
      setDialog({ title: DIALOG_TITLE, message: "저장되었습니다." });
      if (procSel) await onProcDblClick(procSel); // 저장 후 재조회
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `저장 실패: ${(e as Error).message}` }); }
  };

  const dirtyCount = buildPayload().length;
  const detailRowsForGrid = useMemo(() => {
    return detail.rows.map((r) => ({ ...r, editing: true })); // 전행 즉시편집, 잠금 없음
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
          <h2 className="pmx-section">생산계획PBOM (더블클릭 → 공정흐름)</h2>
          <EditableGrid columns={g0.columns}
            rows={master.rows} selectedKey={masterSel} onSelect={setMasterSel}
            onRowDoubleClick={(k) => void onMasterDblClick(k)} onCellChange={() => undefined} comboItems={comboItems} />
        </section>
        <section>
          <h2 className="pmx-section">POP공정흐름 (더블클릭 → 연결공정)</h2>
          <EditableGrid columns={g1.columns}
            rows={procRowsForGrid} selectedKey={procSel} onSelect={setProcSel}
            onRowDoubleClick={(k) => void onProcDblClick(k)} onCellChange={() => undefined} comboItems={comboItems} />
        </section>
        <section>
          <div className="flex items-center justify-between">
            <h2 className="pmx-section">연결공정 (편집)</h2>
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

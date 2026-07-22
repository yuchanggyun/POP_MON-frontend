"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/base-proc-template-plan.json";
import { MessageDialog, DialogState } from "../../work-entry/_components/MessageDialog";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { apiBase, getJson, getObject } from "../../_meta-crud/api";
import { LookupRow, ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import {
  procTemplatePlanBehaviors as behaviors,
  DETAIL_CODEHELP,
  groupHeaderKeys,
  Lookups,
} from "./behaviors";

const screen = config as unknown as ScreenConfig;
const DIALOG_TITLE = "POP 공정템플릿계획";

// 마스터/디테일 컬럼 수가 많고 SP가 반환하는 seq 자원 컬럼을 편집 왕복에 그대로 보존해야 하므로
// (TemplateSeq/ProcTypeSeq/ProcSeq 등) 관대한 record 스키마로 전 컬럼을 통과시킨다.
const anyRow = z.record(z.string(), z.unknown());

const lookupRow = z.object({ seq: z.number(), name: z.string() });
const lookupsSchema = z.object({
  templates: z.array(lookupRow),
  procLocs: z.array(lookupRow),
  factUnits: z.array(lookupRow),
  models: z.array(lookupRow),
  itemClasses: z.array(lookupRow),
});

// 저장 응답 { ok, result }(result=WriteChainResult|null, 단일 MERGE체인). 화면5의 2체인
// { results:{saveMaster,saveItem} }과 달리 단일 체인이라 result 하나만 언랩하면 된다.
const saveResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({ ok: z.boolean(), result: z.any().nullable() }).nullable(),
});
type SaveResult = { ok: boolean; result: unknown };

async function postSave(body: unknown): Promise<SaveResult> {
  const res = await fetch(`${apiBase()}/api/pop/base/proc-template-plan/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (raw as { message?: string; error?: { message?: string } } | null)?.error?.message ??
      (raw as { message?: string } | null)?.message ??
      `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return saveResponseSchema.parse(raw).data ?? { ok: false, result: null };
}

/** MERGE 체인(WriteChainResult) rows에서 거부행(Status!=0)의 Result/Message 표면화. Check 스텝이
 *  없는 단일 MERGE라 대개 발생하지 않지만, SP 예외/부분실패 시 최소한의 단서를 보여준다. */
function extractSaveError(result: unknown): string {
  const rows = (result as { rows?: Record<string, unknown>[] } | null)?.rows ?? [];
  const bad = rows.find((r) => Number(r.Status ?? 0) !== 0);
  return String(bad?.Result ?? bad?.Message ?? "저장 거부(원인 불명)");
}

// 검색폼 코드헬프 컬럼은 config상 dataField가 "이름" 필드(ModelName/ItemClassMName/...)이지만
// 후보조회 API는 대응 Seq 파라미터(ModelSeq/ItemClassSeq/...)를 받는다. SearchSelect는 선택 시
// seq를 그대로 onChange(dataField, seq)로 왕복시키므로(engine 계약), 이 화면에서만 codehelp
// 컨트롤의 dataField를 짝지어진 Seq 필드명으로 치환해 검색 state 키 = API 파라미터 키가 되게 한다.
const SEARCH_CODEHELP_FIELD_REMAP: Record<string, string> = {
  TemplateName: "TemplateSeq",
  FactUnitName: "FactUnit",
  ModelName: "ModelSeq",
  ItemClassMName: "ItemClassSeq",
};

type DetailMode = "schedule" | "actual";

/** 검색 기간 기본값: 최근 90일 ~ +60일 — 무기간 전체 조회(9만행+)의 렌더 폭주 방지.
 *  비우고 조회하면 서버가 전체 범위로 처리한다(2026-07-22 조회불가 결함 픽스). */
function defaultSearch(): Record<string, string> {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const now = new Date();
  const from = new Date(now);
  from.setDate(from.getDate() - 90);
  const to = new Date(now);
  to.setDate(to.getDate() + 60);
  return {
    FactUnit: "",
    SrtDate: iso(from),
    EndDate: iso(to),
    ProdPlanNo: "",
    ModelSeq: "",
    ItemClassSeq: "",
    TemplateSeq: "",
  };
}

/** SP가 datetime을 ISO/문자열로 반환할 수 있어 <input type=date> 값(YYYY-MM-DD)만 취한다. */
function toDateInputValue(v: unknown): string {
  const m = String(v ?? "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : "";
}

// ⚠ 리뷰 수정(Critical): /schedule(evdm_SPDPOPProcTemplatView)은 전 행 PoPProcSeq=0/PoPProcSerl=0
// 고정값을 반환한다(recon §3-B 확정) — useCrudGrid("PoPProcSerl")로 키잉하면 전 행 key="0"이 되어
// (1) updateCell 한 셀 편집이 전 행 동일필드로 전파(공유 스케줄 오염) (2) groupHeaderKeys가 {"0"}로
// 붕괴해 전 행이 readOnly로 잠긴다. EVDM_TPDPOPTemplatePlan의 실PK 5필드(TemplateSeq/TemplatProcNo/
// ProcTypeSeq/ProcTypeProcNo/ProcSeq, save.dto.ts 주석과 일치)로 합성 유니크 키를 만들어 우회한다
// (엔진 useCrudGrid 무변경 — Client 로컬 데이터 변환만). schedule/actual 양쪽 모두 같은 그리드
// 정의(SSNew2)를 공유하므로 동일하게 적용한다.
function withRowKey(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((r) => ({
    ...r,
    _rowKey: `${r.TemplateSeq}_${r.TemplatProcNo}_${r.ProcTypeSeq}_${r.ProcTypeProcNo}_${r.ProcSeq}`,
  }));
}

const WRITE_ENABLED = true; // 게이트는 백엔드가 최종 차단(403) — UI는 시도 허용, 실패 메시지 표출

export default function Client() {
  const masterGridDef = screen.grids[0]; // SSNew — 생산계획 후보(전 컬럼 readOnly)
  const detailGridDef = screen.grids[1]; // SSNew2 — 공정 스케줄(schedule 편집 / actual 읽기전용)

  // 마스터는 후보 리스트 전용(readOnly, 편집/코드헬프 왕복 불요) — config 컬럼 그대로 사용.
  const masterColumns = masterGridDef.columns;
  // 디테일 코드헬프 컬럼(ProcLocName)에 seqField 주입.
  const detailColumns = useMemo(
    () =>
      detailGridDef.columns.map((c) => {
        const map = DETAIL_CODEHELP[c.dataField];
        return map ? { ...c, seqField: map.seqField } : c;
      }),
    [detailGridDef],
  );

  // 검색폼 7필드: codehelp 컨트롤만 dataField를 짝지어진 Seq 필드로 치환(위 리맵 참조).
  // hidden 위젯은 SearchBar가 자체 필터링하므로 여기서는 치환만 하면 된다.
  const searchControls = useMemo(
    () =>
      screen.searchControls.map((c) =>
        c.widget === "codehelp" && SEARCH_CODEHELP_FIELD_REMAP[c.dataField]
          ? { ...c, dataField: SEARCH_CODEHELP_FIELD_REMAP[c.dataField] }
          : c,
      ),
    [],
  );

  const master = useCrudGrid("PoPProcSeq");
  const detail = useCrudGrid("_rowKey"); // 합성 유니크 키(위 withRowKey 참조) — PoPProcSerl 고정값 우회
  const [search, setSearch] = useState<Record<string, string>>(defaultSearch);
  const [lk, setLk] = useState<Lookups>({
    templates: [],
    procLocs: [],
    factUnits: [],
    models: [],
    itemClasses: [],
  });
  const [masterSel, setMasterSel] = useState<string | null>(null);
  const [detailSel, setDetailSel] = useState<string | null>(null);
  // 디테일 2소스: "조회"(schedule, 편집가능) vs 마스터 더블클릭(actual, 읽기전용).
  const [detailMode, setDetailMode] = useState<DetailMode>("schedule");
  // schedule 모드로 적재된 TemplateSeq(행추가 기본값·저장후 재조회·섹션 타이틀에 사용). 0=미적재.
  const [scheduleTemplateSeq, setScheduleTemplateSeq] = useState(0);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [loading, setLoading] = useState(false);

  // 검색폼 코드헬프(60001/18098/2000141/2000084) + 디테일 코드헬프(2000140) 공용.
  const comboItems = useMemo<Record<number, LookupRow[]>>(
    () => ({
      60001: lk.factUnits,
      18098: lk.itemClasses,
      2000141: lk.templates,
      2000084: lk.models,
      2000140: lk.procLocs,
    }),
    [lk],
  );

  useEffect(() => {
    // lookups는 { success, data:{templates,procLocs,factUnits,models,itemClasses} }(객체) → getObject 언랩.
    getObject<Lookups>(
      "/api/pop/base/proc-template-plan/lookups",
      lookupsSchema as unknown as z.ZodType<Lookups>,
    )
      .then(setLk)
      .catch((e: Error) => setDialog({ title: DIALOG_TITLE, message: `콤보 로드 실패: ${e.message}` }));
  }, []);

  const queryCandidates = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        factUnit: search.FactUnit ?? "",
        srtDate: search.SrtDate ?? "",
        endDate: search.EndDate ?? "",
        prodPlanNo: search.ProdPlanNo ?? "",
        modelSeq: String(Number(search.ModelSeq) || 0),
        itemClassSeq: String(Number(search.ItemClassSeq) || 0),
        templateSeq: String(Number(search.TemplateSeq) || 0),
      });
      const data = await getJson(
        `/api/pop/base/proc-template-plan/candidates?${qs.toString()}`,
        anyRow,
      );
      master.load(data as unknown as Record<string, unknown>[]);
      detail.load([]);
      setMasterSel(null);
      setDetailSel(null);
      setDetailMode("schedule");
      setScheduleTemplateSeq(0);
    } catch (e) {
      setDialog({ title: DIALOG_TITLE, message: `조회 실패: ${(e as Error).message}` });
    } finally {
      setLoading(false);
    }
  };

  /** "조회" 버튼(검색폼 TemplateSeq 또는 선택 마스터 TemplateSeq) → /schedule(편집가능). */
  const loadSchedule = async (templateSeq: number) => {
    if (templateSeq <= 0) {
      setDialog({ title: DIALOG_TITLE, message: "공정템플릿을 검색폼에서 선택하거나 후보 행을 먼저 선택하세요." });
      return;
    }
    try {
      const data = await getJson(
        `/api/pop/base/proc-template-plan/schedule?templateSeq=${templateSeq}`,
        anyRow,
      );
      detail.load(withRowKey(data as unknown as Record<string, unknown>[]));
      setDetailMode("schedule");
      setScheduleTemplateSeq(templateSeq);
      setDetailSel(null);
    } catch (e) {
      setDialog({ title: DIALOG_TITLE, message: `공정 스케줄 조회 실패: ${(e as Error).message}` });
    }
  };

  const onQueryScheduleClick = () => {
    const selectedMasterRow = master.rows.find((r) => r.key === masterSel);
    const seq = Number(search.TemplateSeq) || Number(selectedMasterRow?.data.TemplateSeq ?? 0) || 0;
    void loadSchedule(seq);
  };

  const onMasterSelect = (key: string) => setMasterSel(key);

  /** 마스터 행 더블클릭 → /actual(읽기전용) + 검색폼 필드 채우기(Lua mtd6_exec4 포팅). */
  const onMasterDoubleClick = async (key: string) => {
    const row = master.rows.find((r) => r.key === key);
    if (!row) return;
    setSearch({
      FactUnit: String(row.data.FactUnit ?? ""),
      SrtDate: toDateInputValue(row.data.SrtDate),
      EndDate: toDateInputValue(row.data.EndDate),
      ProdPlanNo: String(row.data.ProdPlanNo ?? ""),
      ModelSeq: String(row.data.ModelSeq ?? ""),
      ItemClassSeq: String(row.data.ItemClassSeq ?? ""),
      TemplateSeq: String(row.data.TemplateSeq ?? ""),
    });
    const popProcSeq = Number(row.data.PoPProcSeq) || 0;
    if (popProcSeq <= 0) return;
    try {
      const data = await getJson(
        `/api/pop/base/proc-template-plan/actual?popProcSeq=${popProcSeq}`,
        anyRow,
      );
      detail.load(withRowKey(data as unknown as Record<string, unknown>[]));
      setDetailMode("actual");
      setScheduleTemplateSeq(0);
      setDetailSel(null);
    } catch (e) {
      setDialog({ title: DIALOG_TITLE, message: `실적 조회 실패: ${(e as Error).message}` });
    }
  };

  // 그룹헤더(ProcTypeSeq='0') 행은 schedule 모드에서도 readOnly(Lua mtd3/mtd6 포팅).
  // requireDoubleClickToEdit=false(즉시 편집)이므로 editing 플래그를 렌더 레이어에서 모드별로
  // 파생시킨다(useCrudGrid 상태 자체는 건드리지 않음 — 엔진 무변경).
  const detailRowsForGrid = useMemo(() => {
    const headerKeys = new Set(groupHeaderKeys(detail.rows));
    return detail.rows.map((r) => ({
      ...r,
      editing: detailMode === "schedule" && !headerKeys.has(r.key),
    }));
  }, [detail.rows, detailMode]);

  // 디테일 셀 변경: ProcLocName 코드헬프 왕복(behaviors) — schedule 모드만(actual은 항상 readOnly라
  // EditableGrid가 editing=false로 렌더해 애초에 onCellChange가 발화하지 않는다. 이중 방어로 가드).
  const onDetailCellChange = (key: string, field: string, value: unknown) => {
    if (detailMode !== "schedule") return;
    detail.updateCell(key, field, value, (d, f, v) => behaviors.applyDetailCellChange(d, f, v, lk));
  };

  const addDetailRow = () => {
    if (detailMode !== "schedule" || scheduleTemplateSeq <= 0) return;
    // 빈행: ProcTypeSeq/ProcSeq 등 PK 자원 컬럼은 코드헬프/입력 위젯이 없어(hidden) 사용자가 채울 수
    // 없다 — 저장 시 ProcTypeSeq<=0 조건으로 자동 제외된다(서버도 동일 조건으로 드롭, 브리프 §제약1).
    detail.addRow({
      PoPProcSeq: 0,
      PoPProcSerl: 0,
      TemplateSeq: scheduleTemplateSeq,
      TemplatProcNo: "",
      ProcTypeSeq: 0,
      ProcTypeProcNo: "",
      ProcSeq: 0,
      ProcName: "",
      StdWorkTime: 0,
      ProcLocSeq: 0,
      ProcLocName: "",
      WorkStrDay: "",
      WorkStrTime: "",
      WorkEndDay: "",
      WorkEndTime: "",
      WorkerQty: 0,
      AllManHour: "",
    });
  };

  const buildSavePayload = () =>
    detail.dirtyRows
      .filter((r) => Number(r.data.ProcTypeSeq ?? 0) > 0) // 그룹헤더/빈행 제외(서버도 동일 조건 드롭)
      .map((r) => ({
        TemplateSeq: Number(r.data.TemplateSeq ?? 0),
        TemplatProcNo: String(r.data.TemplatProcNo ?? ""),
        ProcTypeSeq: Number(r.data.ProcTypeSeq ?? 0),
        ProcTypeProcNo: String(r.data.ProcTypeProcNo ?? ""),
        ProcSeq: Number(r.data.ProcSeq ?? 0),
        ProcLocSeq: Number(r.data.ProcLocSeq ?? 0),
        WorkStrDay: String(r.data.WorkStrDay ?? ""),
        WorkStrTime: String(r.data.WorkStrTime ?? ""),
        WorkEndDay: String(r.data.WorkEndDay ?? ""),
        WorkEndTime: String(r.data.WorkEndTime ?? ""),
        WorkerQty: Number(r.data.WorkerQty ?? 0),
      }));

  const doSave = async () => {
    const rows = buildSavePayload();
    if (rows.length === 0) {
      setDialog({ title: DIALOG_TITLE, message: "변경사항이 없습니다." });
      return;
    }
    try {
      const res = await postSave({ rows });
      if (!res.ok) {
        setDialog({ title: DIALOG_TITLE, message: `저장 실패: ${extractSaveError(res.result)}` });
        return;
      }
      setDialog({ title: DIALOG_TITLE, message: "저장되었습니다." });
      // Lua mtd5_exec7 포팅: 저장 후 자동 재조회.
      if (scheduleTemplateSeq > 0) await loadSchedule(scheduleTemplateSeq);
    } catch (e) {
      setDialog({ title: DIALOG_TITLE, message: `저장 실패: ${(e as Error).message}` });
    }
  };

  /** 저장 클릭 → 확인 배지(공유 영향 안내) → 확인 시에만 POST. actual(읽기전용) 모드는 저장 불가. */
  const onSaveClick = () => {
    if (detailMode !== "schedule") return;
    if (buildSavePayload().length === 0) {
      setDialog({ title: DIALOG_TITLE, message: "변경사항이 없습니다." });
      return;
    }
    setDialog({
      title: DIALOG_TITLE,
      message: "저장 시 이 템플릿을 사용하는 생산계획들에 공유 반영됩니다. 계속하시겠습니까?",
      confirm: true,
      onYes: () => void doSave(),
    });
  };

  const dirtyDetailCount = detail.dirtyRows.filter((r) => Number(r.data.ProcTypeSeq ?? 0) > 0).length;

  return (
    <main className="mx-auto flex max-w-[1700px] flex-col gap-4 p-6">
      <h1 className="text-[19px] font-bold tracking-tight text-[var(--pmx-ink)]">{screen.caption.replace("_evdm", "")}</h1>
      <SearchBar
        controls={searchControls}
        values={search}
        onChange={(field, v) => setSearch((prev) => ({ ...prev, [field]: v }))}
        comboItems={comboItems}
        onSubmit={queryCandidates}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <section className="flex min-w-0 flex-col gap-2 lg:w-2/5">
          <div className="flex items-center justify-between">
            <h2 className="pmx-section">생산계획 후보 (검색)</h2>
          </div>
          {loading && <p className="text-sm text-gray-400">조회 중…</p>}
          <EditableGrid
            columns={masterColumns}
            rows={master.rows}
            selectedKey={masterSel}
            onSelect={onMasterSelect}
            onRowDoubleClick={(k) => void onMasterDoubleClick(k)}
            onCellChange={() => undefined} // 마스터는 후보 리스트 전용(readOnly) — 편집 없음
            comboItems={comboItems}
          />
        </section>

        <section className="flex min-w-0 flex-col gap-2 lg:w-3/5">
          <div className="flex items-center justify-between">
            <h2 className="pmx-section">
              공정 스케줄 {detailMode === "actual" ? "(실적 참고 · 읽기전용)" : "(편집)"}
              {scheduleTemplateSeq > 0 ? ` — TemplateSeq ${scheduleTemplateSeq}` : ""}
            </h2>
            <div className="flex gap-2">
              <button type="button" className="h-8 rounded border border-gray-300 bg-white px-3 text-sm" onClick={onQueryScheduleClick}>
                조회
              </button>
              <button
                type="button"
                disabled={!WRITE_ENABLED || detailMode !== "schedule" || scheduleTemplateSeq <= 0}
                className="h-8 rounded border border-gray-300 bg-white px-3 text-sm disabled:opacity-40"
                onClick={addDetailRow}
              >
                행추가
              </button>
              {/* 삭제 UI 없음(원본 충실 — MERGE에 DELETE 미지원) */}
              <button
                type="button"
                disabled={!WRITE_ENABLED || detailMode !== "schedule" || dirtyDetailCount === 0}
                className="h-8 rounded bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
                onClick={onSaveClick}
              >
                저장{dirtyDetailCount > 0 ? ` (${dirtyDetailCount})` : ""}
              </button>
            </div>
          </div>
          <EditableGrid
            columns={detailColumns}
            rows={detailRowsForGrid}
            selectedKey={detailSel}
            onSelect={setDetailSel}
            onRowDoubleClick={() => undefined} // 디테일은 더블클릭 편집 진입 불요(즉시 편집)
            onCellChange={onDetailCellChange}
            comboItems={comboItems}
          />
        </section>
      </div>

      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </main>
  );
}

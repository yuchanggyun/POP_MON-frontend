"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/plan-create.json";
import { MessageDialog, DialogState } from "../../work-entry/_components/MessageDialog";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { getJson, getObject, postRaw } from "../../_meta-crud/api";
import { LookupRow, ScreenConfig, ScreenColumn } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import {
  isExistingPlan, isGroupHeader, withDetailRowKey, stampMasterContext, stripInternalFields,
  buildSavePlanPayload, buildBatchPayload, buildShiftProcPayload, buildShiftAllPayload,
  cascadeCheckKeys, validateAddDateInput, previewReady, withEditableDetailDates,
  LOCKED_ON_EXISTING, CODEHELP_MAP, Lookups,
  masterRowClass, masterRowBadge, detailRowClass, detailRowBadge,
} from "./behaviors";

const screen = config as unknown as ScreenConfig;
const DIALOG_TITLE = "POP 공정계획생성";
const API = "/api/pop/plan/create";

type Row = Record<string, unknown>;

const anyRow = z.record(z.string(), z.unknown());
const lookupRow = z.object({ seq: z.number(), name: z.string() });
const templateLookupRow = lookupRow.extend({ itemClassSeq: z.number() });
const lookupsSchema = z.object({
  factUnits: z.array(lookupRow),
  templates: z.array(templateLookupRow),
  itemClasses: z.array(lookupRow),
  procLocations: z.array(lookupRow),
  models: z.array(lookupRow),
});

// 저장 응답 { ok, result }(단일 체인). save-plan만 mintedPoPProcSeq 동반(원본 Lua row1 고정 quirk 교정).
const saveResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({ ok: z.boolean(), result: z.any().nullable() }).nullable(),
});
const savePlanResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({ ok: z.boolean(), result: z.any().nullable(), mintedPoPProcSeq: z.number().nullable() }).nullable(),
});

// 전송은 엔진 postRaw에 위임(credentials:"include" 단일 소스). 화면7/8 선례와 동일 계약.
// N1: 모든 쓰기 POST의 단일 choke point — stripInternalFields로 `_`접두 프론트 내부 필드(_rowKey/
// _drillMasterKey/_drillIsExisting)를 여기서 일괄 제거한 뒤 전송한다.
async function postSavePlan(rows: Row[]) {
  const raw = await postRaw(`${API}/save-plan`, { rows: stripInternalFields(rows) });
  return savePlanResponseSchema.parse(raw).data ?? { ok: false, result: null, mintedPoPProcSeq: null };
}
async function postWrite(path: string, rows: Row[]) {
  const raw = await postRaw(`${API}${path}`, { rows: stripInternalFields(rows) });
  return saveResponseSchema.parse(raw).data ?? { ok: false, result: null };
}

/** WriteChainResult rows에서 거부행(Status!=0)의 Result/Message 표면화(화면5 proc-template-plan 선례 복제). */
function extractServerMessage(result: unknown): string {
  const rows = (result as { rows?: Row[] } | null)?.rows ?? [];
  const bad = rows.find((r) => Number(r.Status ?? 0) !== 0);
  return String(bad?.Result ?? bad?.Message ?? "처리 거부(원인 불명)");
}

function pad2(n: number): string { return String(n).padStart(2, "0"); }
function toISO(d: Date): string { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function isoToYmd(s: string): string { return s.replace(/-/g, ""); }

/** 코드헬프(cellType 2) 컬럼에 seqField 동반 주입 — 화면7/8 detailColumns 선례와 동일 델타. */
const withCodehelp = (cols: ScreenColumn[]): ScreenColumn[] =>
  cols.map((c) => (CODEHELP_MAP[c.dataField] ? { ...c, seqField: CODEHELP_MAP[c.dataField].seqField } : c));

export default function Client() {
  const [g0, g1] = [screen.grids[0], screen.grids[1]]; // SSNew(마스터)/SSNew2(공정상세)
  // 검색폼 7필드는 DataBlock1 소속만(DataBlock2는 선택 마스터행의 신규계획 초안 필드 — 그리드 셀 편집으로 채운다).
  // 조회조건 순서 보정: config 배열은 EndDate("~")가 2번째·SrtDate("생산계획시작일")가 맨 끝이라 "시작일 ~ 종료일"
  // 한 쌍이 갈라져 렌더된다(컨트롤 메타에 좌표 없음). SrtDate를 EndDate 바로 앞으로 옮겨 원본 화면처럼 붙인다.
  // config·SearchBar 엔진 무변경 — 조회 파라미터는 dataField 기준이라 순서와 무관.
  const searchControls = useMemo(() => {
    const db1 = screen.searchControls.filter((c) => c.dataBlock === "DataBlock1");
    const srt = db1.find((c) => c.dataField === "SrtDate");
    const rest = db1.filter((c) => c.dataField !== "SrtDate");
    const endIdx = rest.findIndex((c) => c.dataField === "EndDate");
    if (!srt || endIdx < 0) return db1;
    return [...rest.slice(0, endIdx), srt, ...rest.slice(endIdx)];
  }, []);

  const masterColumns = useMemo<ScreenColumn[]>(
    () => withCodehelp(g0.columns).map((c) => (c.dataField === "ProcSrtDate" ? { ...c, cellType: 0 } : c)),
    // ProcSrtDate: 원본 cellType 6(일시)은 엔진 EditableGrid가 항상 표시전용 처리 — 신규계획 초안(공정계획
    // 시작일)을 그리드 셀에서 직접 입력해 자동 미리보기를 트리거해야 하므로(브리프 델타#6) 텍스트 편집형으로
    // 오버라이드(YYYYMMDD 직접입력). 엔진(EditableGrid) 자체는 무변경 — config 파생 컬럼만 로컬 오버라이드.
    [g0],
  );
  const detailColumns = useMemo<ScreenColumn[]>(
    () => withEditableDetailDates(withCodehelp(g1.columns)),
    // SrtDate/EndDate: 마스터 ProcSrtDate 오버라이드(위 76-80행)와 동일 사유 — 엔진 EditableGrid가 cellType 6을
    // 항상 표시전용 강제하므로 텍스트 편집형(0)으로 로컬 오버라이드(Critical-2, behaviors.withEditableDetailDates).
    [g1],
  );

  const master = useCrudGrid("ProdPlanSeq"); // SSNew
  const detail = useCrudGrid("_rowKey");     // SSNew2 — withDetailRowKey로 합성키 부여

  const [search, setSearch] = useState<Record<string, string>>(() => {
    const t = new Date();
    return {
      FactUnitName: "", ProdPlanNo: "", ModelName: "", TemplateName: "", ItemClassMName: "",
      SrtDate: toISO(t), EndDate: toISO(new Date(t.getTime() + 7 * 86400000)), // 기본 오늘~+7일(결정 #4)
    };
  });
  const [lk, setLk] = useState<Lookups>({ factUnits: [], templates: [], itemClasses: [], procLocations: [], models: [] });
  const [masterSel, setMasterSel] = useState<string | null>(null);
  const [detailSel, setDetailSel] = useState<string | null>(null);
  const [checkedMasterKeys, setCheckedMasterKeys] = useState<Set<string>>(new Set());
  const [checkedDetailKeys, setCheckedDetailKeys] = useState<Set<string>>(new Set());
  const [batchAddDate, setBatchAddDate] = useState("");
  const [dialog, setDialog] = useState<DialogState | null>(null);

  useEffect(() => {
    getObject<Lookups>(`${API}/lookups`, lookupsSchema as unknown as z.ZodType<Lookups>)
      .then(setLk)
      .catch((e: Error) => setDialog({ title: DIALOG_TITLE, message: `콤보 로드 실패: ${e.message}` }));
  }, []);

  // 템플릿 코드헬프(2000141) — 선택 마스터행 ItemClassSeq로 필터. 0건이면 전체 표시(원본 코드헬프 실용 폴백).
  const filteredTemplates = useMemo(() => {
    const sel = master.rows.find((r) => r.key === masterSel);
    const itemClassSeq = sel ? Number(sel.data.ItemClassSeq) || 0 : 0;
    if (itemClassSeq <= 0) return lk.templates;
    const filtered = lk.templates.filter((t) => t.itemClassSeq === itemClassSeq);
    return filtered.length > 0 ? filtered : lk.templates;
  }, [lk.templates, master.rows, masterSel]);

  const comboItems = useMemo<Record<number, LookupRow[]>>(() => ({
    60001: lk.factUnits,        // 검색폼 생산사업장
    2000141: filteredTemplates, // 검색폼 공정템플릿 + 마스터그리드 TemplateName
    18098: lk.itemClasses,      // 검색폼 중분류 + 마스터그리드 ItemClassMName(표시전용)
    2000140: lk.procLocations,  // 상세그리드 공정로케이션
    2000084: lk.models,         // 검색폼 기종
    2000104: lk.models,         // 마스터그리드 기종(표시전용)
  }), [lk, filteredTemplates]);

  // 조회 — 7파라미터. 반환값을 그대로 넘겨 저장 후 재조회+재드릴 시 최신 데이터로 즉시 재매칭한다.
  const queryList = async (): Promise<Row[] | null> => {
    try {
      const qs = new URLSearchParams({
        factUnit: String(Number(search.FactUnitName) || 0),
        srtDate: isoToYmd(search.SrtDate),
        endDate: isoToYmd(search.EndDate),
        prodPlanNo: search.ProdPlanNo || "",
        modelSeq: String(Number(search.ModelName) || 0),
        templateSeq: String(Number(search.TemplateName) || 0),
        itemClassSeq: String(Number(search.ItemClassMName) || 0),
      });
      const data = (await getJson(`${API}/list?${qs}`, anyRow)) as Row[];
      master.load(data);
      detail.load([]);
      setMasterSel(null); setDetailSel(null);
      setCheckedMasterKeys(new Set()); setCheckedDetailKeys(new Set());
      return data;
    } catch (e) {
      setDialog({ title: DIALOG_TITLE, message: `조회 실패: ${(e as Error).message}` });
      return null;
    }
  };

  // 이원 드릴(mtd7_exec2 분기): 기존계획=drill-existing / 신규 초안=템플릿+시작일 충족 시 drill-preview.
  // Critical-1: 드릴 시점 rowData(마스터 컨텍스트)를 즉시 각 상세행에 스탬프(stampMasterContext) —
  // 이후 masterSel이 다른 행으로 바뀌어도 저장/일정변경은 이 스탬프만 참조하므로 선택-드릴 불일치가 불가능하다.
  const drillMasterRow = async (rowData: Row, opts?: { silent?: boolean }) => {
    if (isExistingPlan(rowData)) {
      try {
        const data = (await getJson(`${API}/drill-existing?poPProcSeq=${Number(rowData.PoPProcSeq) || 0}`, anyRow)) as Row[];
        detail.load(withDetailRowKey(stampMasterContext(data, rowData)));
      } catch (e) { setDialog({ title: DIALOG_TITLE, message: `기존계획 조회 실패: ${(e as Error).message}` }); }
      return;
    }
    if (previewReady({ TemplateSeq: rowData.TemplateSeq, ProcSrtDate: rowData.ProcSrtDate })) {
      try {
        const data = (await getJson(
          `${API}/drill-preview?templateSeq=${Number(rowData.TemplateSeq) || 0}&procSrtDate=${String(rowData.ProcSrtDate ?? "")}`,
          anyRow,
        )) as Row[];
        detail.load(withDetailRowKey(stampMasterContext(data, rowData)));
      } catch (e) { setDialog({ title: DIALOG_TITLE, message: `미리보기 실패: ${(e as Error).message}` }); }
      return;
    }
    if (!opts?.silent) setDialog({ title: DIALOG_TITLE, message: "템플릿과 시작일을 입력하세요" });
  };

  const onMasterDblClick = async (key: string) => {
    const row = master.rows.find((r) => r.key === key); if (!row) return;
    setMasterSel(key); setDetailSel(null); setCheckedDetailKeys(new Set());
    await drillMasterRow(row.data);
  };

  // TemplateName 코드헬프 선택 시 Seq+Name 동시 주입(화면7/8 applyDetailCellChange 선례와 동일 shape).
  const applyMasterCellChange = (data: Row, field: string, value: unknown): Row => {
    if (field === "TemplateName") {
      const sel = lk.templates.find((t) => Number(t.seq) === Number(value));
      return { ...data, TemplateSeq: sel ? sel.seq : Number(value) || 0, TemplateName: sel ? sel.name : data.TemplateName };
    }
    return { ...data, [field]: value };
  };

  const toggleMasterCheck = (key: string, checked: unknown) => {
    setCheckedMasterKeys((prev) => {
      const next = new Set(prev);
      if (String(checked) === "1") next.add(key); else next.delete(key);
      return next;
    });
  };

  const onMasterCellChange = (key: string, field: string, value: unknown) => {
    setMasterSel(key); // M2: 편집셀 클릭이 tr onClick을 못 타는 엔진 특성 보완 — 자동 미리보기 조용한 미발화 해소
    if (field === "Select") { toggleMasterCheck(key, value); return; }
    const row = master.rows.find((r) => r.key === key); if (!row) return;
    if (isExistingPlan(row.data) && LOCKED_ON_EXISTING.has(field)) return; // 기존계획 잠금(브리프 델타#7)
    master.updateCell(key, field, value, applyMasterCellChange);
    // 신규 행 자동 미리보기(결정 #2) — 템플릿/시작일 편집 + previewReady일 때만, 조용히 재호출.
    // ④ 리뷰 정정: "선택된 행일 때만"이라는 단서가 스펙 §2에 없다 — previewReady 게이트 + silent가 오발화를
    // 막고, stampMasterContext가 드릴 시점 정합을 보장하므로 `key === masterSel` 가드는 불필요(오히려 M2가
    // 남긴 stale-state 잔여 원인이었다). 편집 중인 행(key) 자신을 기준으로 즉시 판정한다.
    if (field === "TemplateName" || field === "ProcSrtDate") {
      const nextData = applyMasterCellChange(row.data, field, value);
      if (!isExistingPlan(nextData)) void drillMasterRow(nextData, { silent: true });
    }
  };

  // ProcLocName 코드헬프 선택 시 Seq+Name 동시 주입.
  const applyDetailCellChange = (data: Row, field: string, value: unknown): Row => {
    if (field === "ProcLocName") {
      const sel = lk.procLocations.find((p) => Number(p.seq) === Number(value));
      return { ...data, ProcLocSeq: sel ? sel.seq : Number(value) || 0, ProcLocName: sel ? sel.name : data.ProcLocName };
    }
    return { ...data, [field]: value };
  };

  const toggleDetailCheck = (key: string, checked: unknown) => {
    if (String(checked) === "1") {
      const keys = cascadeCheckKeys(detail.rows, key); // mtd17 — 체크지점 이후 전부 체크(헤더 제외)
      setCheckedDetailKeys((prev) => new Set([...prev, ...keys]));
    } else {
      setCheckedDetailKeys((prev) => { const next = new Set(prev); next.delete(key); return next; });
    }
  };

  const onDetailCellChange = (key: string, field: string, value: unknown) => {
    const row = detail.rows.find((r) => r.key === key);
    if (row && isGroupHeader(row.data)) return; // 그룹헤더 잠금(isCellLocked 1차 방어 + 중복가드)
    if (field === "Select") { toggleDetailCheck(key, value); return; }
    detail.updateCell(key, field, value, applyDetailCellChange);
  };

  const checkedMasterRows = useMemo(
    () => master.rows.filter((r) => checkedMasterKeys.has(r.key)).map((r) => r.data),
    [master.rows, checkedMasterKeys],
  );
  const checkedDetailRows = useMemo(
    () => detail.rows.filter((r) => checkedDetailKeys.has(r.key)).map((r) => r.data),
    [detail.rows, checkedDetailKeys],
  );
  // Critical-1: masterSel을 다시 찾지 않는다 — 상세행에 이미 스탬프된 드릴 시점 마스터 컨텍스트만 쓴다.
  const savePlanRows = useMemo(
    () => buildSavePlanPayload(detail.rows.map((r) => r.data)),
    [detail.rows],
  );

  // 개별계획저장 — mtd5_exec7 재현: 성공 → 재조회 → 드릴 시점 스탬프(_drillMasterKey)로 동일 계획 재매칭 → 재드릴.
  // Critical-1: masterSel 미참조(드릴 이후 마스터 선택이 바뀌어도 저장 대상은 드릴 시점 스탬프 고정).
  // M4: 채번(mintedPoPProcSeq) 라이트백 제거 — 직후 queryList 재조회로 어차피 최신값을 받으므로 무의미했다.
  const doSavePlan = async () => {
    const rows = buildSavePlanPayload(detail.rows.map((r) => r.data));
    if (rows.length === 0) { setDialog({ title: DIALOG_TITLE, message: "저장할 공정이 없습니다." }); return; }
    const drillMasterKey = String(rows[0]?._drillMasterKey ?? "");
    try {
      const res = await postSavePlan(rows);
      if (!res.ok) { setDialog({ title: DIALOG_TITLE, message: extractServerMessage(res.result) }); return; }
      setDialog({ title: DIALOG_TITLE, message: "저장되었습니다." });
      const refreshed = await queryList();
      const match = refreshed?.find((r) => String(r.ProdPlanSeq) === drillMasterKey);
      if (match) { setMasterSel(String(match.ProdPlanSeq)); await drillMasterRow(match); }
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `저장 실패: ${(e as Error).message}` }); }
  };

  // 일괄계획저장 — 기존계획 행은 buildBatchPayload가 제외(skippedExisting 안내 후 진행 확인).
  const doSaveAll = async () => {
    const { rows, skippedExisting } = buildBatchPayload(checkedMasterRows);
    if (rows.length === 0) { setDialog({ title: DIALOG_TITLE, message: "일괄저장할 신규 계획이 없습니다(템플릿·시작일을 입력하세요)." }); return; }
    const runSaveAll = async () => {
      try {
        const res = await postWrite("/save-all", rows);
        if (!res.ok) { setDialog({ title: DIALOG_TITLE, message: extractServerMessage(res.result) }); return; }
        setDialog({ title: DIALOG_TITLE, message: "일괄저장되었습니다." });
        await queryList();
      } catch (e) { setDialog({ title: DIALOG_TITLE, message: `일괄저장 실패: ${(e as Error).message}` }); }
    };
    if (skippedExisting > 0) {
      setDialog({
        title: DIALOG_TITLE, message: `기존 계획 ${skippedExisting}건은 제외됩니다(수정은 개별저장). 계속하시겠습니까?`,
        confirm: true, onYes: () => void runSaveAll(),
      });
    } else {
      await runSaveAll();
    }
  };

  // 일괄계획삭제 — 기존계획 행만 전송(신규 포함 시 안내), 확인 후 /delete-all(백엔드 D 주입).
  const doDeleteAll = async () => {
    const existing = checkedMasterRows.filter(isExistingPlan);
    const skipped = checkedMasterRows.length - existing.length;
    if (existing.length === 0) { setDialog({ title: DIALOG_TITLE, message: "삭제할 저장된 계획이 없습니다." }); return; }
    const runDelete = async () => {
      try {
        const res = await postWrite("/delete-all", existing);
        if (!res.ok) { setDialog({ title: DIALOG_TITLE, message: extractServerMessage(res.result) }); return; }
        setDialog({ title: DIALOG_TITLE, message: "삭제되었습니다." });
        await queryList();
      } catch (e) { setDialog({ title: DIALOG_TITLE, message: `삭제 실패: ${(e as Error).message}` }); }
    };
    const message = skipped > 0
      ? `미저장 계획 ${skipped}건은 제외됩니다. 선택한 계획을 삭제하시겠습니까?`
      : "선택한 계획을 삭제하시겠습니까?"; // msg1019 재현
    setDialog({ title: DIALOG_TITLE, message, confirm: true, onYes: () => void runDelete() });
  };

  // 일괄일정변경 — 행별 AddDate 우선(없으면 전역값), 기존계획 행만 대상(T6 리뷰 픽스: 검증 순서 결함 해소).
  const doShiftAll = async () => {
    const existingChecked = checkedMasterRows.filter(isExistingPlan);
    const skippedNew = checkedMasterRows.length - existingChecked.length;
    const { rows, error } = buildShiftAllPayload(existingChecked, Number(batchAddDate) || 0);
    if (error) { setDialog({ title: DIALOG_TITLE, message: error }); return; }
    // 누적M3: 체크한 계획이 전부 미저장(신규) 행이라 필터링된 경우 제외 건수를 명시.
    if (rows.length === 0) { setDialog({ title: DIALOG_TITLE, message: `미저장 계획 ${skippedNew}건은 일정변경 대상이 아닙니다` }); return; }
    try {
      const res = await postWrite("/shift-all", rows);
      if (!res.ok) { setDialog({ title: DIALOG_TITLE, message: extractServerMessage(res.result) }); return; }
      setDialog({ title: DIALOG_TITLE, message: "일정이 변경되었습니다." });
      await queryList();
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `일정변경 실패: ${(e as Error).message}` }); }
  };

  // 개별일정변경 — mtd18_exec6 재현: 재조회 후 드릴 시점 스탬프(_drillMasterKey)로 동일 계획 재매칭 + 재드릴.
  // Critical-1: masterSel 미참조. M3: 미리보기 행(PoPProcSeq<=0) 체크 시 백엔드 400 이전에 프론트에서 안내.
  const doShiftProc = async () => {
    const addDate = Number(batchAddDate) || 0;
    const err = validateAddDateInput(addDate);
    if (err) { setDialog({ title: DIALOG_TITLE, message: err }); return; }
    if (checkedDetailRows.length === 0) { setDialog({ title: DIALOG_TITLE, message: "일정을 변경할 공정을 선택하세요." }); return; }
    if (checkedDetailRows.some((r) => !isExistingPlan(r))) {
      setDialog({ title: DIALOG_TITLE, message: "미리보기 행은 일정변경 대상이 아닙니다 — 저장 후 가능" });
      return;
    }
    const rows = buildShiftProcPayload(checkedDetailRows, addDate);
    // N3: 헤더 필터 후 0건이면 POST하지 않는다(빈 rows로 전송해 ok:true 응답을 "일정이 변경되었습니다"로
    // 오표시하는 것을 방지 — 위 두 가드로 실사용 경로에선 도달하지 않지만 방어적으로 유지).
    if (rows.length === 0) { setDialog({ title: DIALOG_TITLE, message: "일정을 변경할 공정을 선택하세요." }); return; }
    const drillMasterKey = String(rows[0]?._drillMasterKey ?? "");
    try {
      const res = await postWrite("/shift-proc", rows);
      if (!res.ok) { setDialog({ title: DIALOG_TITLE, message: extractServerMessage(res.result) }); return; }
      setDialog({ title: DIALOG_TITLE, message: "일정이 변경되었습니다." });
      const refreshed = await queryList();
      const match = refreshed?.find((r) => String(r.ProdPlanSeq) === drillMasterKey);
      if (match) { setMasterSel(String(match.ProdPlanSeq)); await drillMasterRow(match); }
    } catch (e) { setDialog({ title: DIALOG_TITLE, message: `일정변경 실패: ${(e as Error).message}` }); }
  };

  // 전행 즉시편집(체크박스/코드헬프/텍스트 셀 활성) + Select 오버레이(체크상태는 로컬 Set이 단일 소스).
  const masterRowsForGrid = useMemo(
    () => master.rows.map((r) => ({ ...r, editing: true, data: { ...r.data, Select: checkedMasterKeys.has(r.key) ? 1 : 0 } })),
    [master.rows, checkedMasterKeys],
  );
  const detailRowsForGrid = useMemo(
    () => detail.rows.map((r) => ({ ...r, editing: true, data: { ...r.data, Select: checkedDetailKeys.has(r.key) ? 1 : 0 } })),
    [detail.rows, checkedDetailKeys],
  );

  return (
    <main className="mx-auto flex max-w-[1900px] flex-col gap-4 p-6">
      <h1 className="text-[19px] font-bold">{screen.caption.replace("_evdm", "")}</h1>
      <SearchBar
        controls={searchControls}
        values={search}
        onChange={(field, v) => setSearch((p) => ({ ...p, [field]: v }))}
        comboItems={comboItems}
        onSubmit={() => void queryList()}
      />
      {/* 좌우 마스터(40%)·디테일(60%) — 화면3/화면5 선례(a9a6cc4·4d9bb31)와 동일. lg 미만은 상하 폴백. */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <section className="flex min-w-0 flex-col gap-2 lg:w-2/5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="pmx-section">생산계획 (더블클릭/셀편집 → 공정 미리보기 · 체크 → 일괄처리)</h2>
            <span className="text-[11px] text-[var(--pmx-muted)]">행 색상: <span className="pmx-chip pmx-chip-info">저장됨</span> = 저장된 계획</span>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-[13px]">
                일정미루기(일)
                <input
                  type="number"
                  className="pmx-control h-8 w-20"
                  value={batchAddDate}
                  onChange={(e) => setBatchAddDate(e.target.value)}
                />
              </label>
              <button type="button" disabled={checkedMasterRows.length === 0} onClick={() => void doSaveAll()} className="h-8 rounded border px-3 text-sm disabled:opacity-40">일괄저장</button>
              <button type="button" disabled={checkedMasterRows.length === 0} onClick={() => void doDeleteAll()} className="h-8 rounded border px-3 text-sm disabled:opacity-40">일괄삭제</button>
              <button type="button" disabled={checkedMasterRows.length === 0} onClick={() => void doShiftAll()} className="h-8 rounded border px-3 text-sm disabled:opacity-40">일괄일정변경</button>
            </div>
          </div>
          <EditableGrid columns={masterColumns}
            rows={masterRowsForGrid} selectedKey={masterSel} onSelect={setMasterSel}
            onRowDoubleClick={(k) => void onMasterDblClick(k)} onCellChange={onMasterCellChange} comboItems={comboItems}
            isCellLocked={(row, col) => isExistingPlan(row.data) && LOCKED_ON_EXISTING.has(col.dataField)}
            rowClassName={(row) => masterRowClass(row.data)} rowBadge={(row) => masterRowBadge(row.data)} />
        </section>
        <section className="flex min-w-0 flex-col gap-2 lg:w-3/5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="pmx-section">공정계획 (편집)</h2>
            <span className="text-[11px] text-[var(--pmx-muted)]">행 색상: <span className="pmx-chip pmx-chip-mod">작업시작</span> = 최초작업일시 입력</span>
            <div className="flex gap-2">
              <button type="button" disabled={!masterSel || checkedDetailRows.length === 0} onClick={() => void doShiftProc()} className="h-8 rounded border px-3 text-sm disabled:opacity-40">개별일정변경</button>
              <button type="button" disabled={savePlanRows.length === 0} onClick={() => void doSavePlan()} className="h-8 rounded bg-emerald-600 px-4 text-sm text-white disabled:opacity-40">저장{savePlanRows.length > 0 ? ` (${savePlanRows.length})` : ""}</button>
            </div>
          </div>
          <EditableGrid columns={detailColumns}
            rows={detailRowsForGrid} selectedKey={detailSel} onSelect={setDetailSel}
            onRowDoubleClick={() => undefined} onCellChange={onDetailCellChange} comboItems={comboItems}
            isCellLocked={(row) => isGroupHeader(row.data)}
            rowClassName={(row) => detailRowClass(row.data)} rowBadge={(row) => detailRowBadge(row.data)} />
        </section>
      </div>
      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </main>
  );
}

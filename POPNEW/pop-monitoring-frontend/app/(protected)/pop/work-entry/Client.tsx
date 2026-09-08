// app/(protected)/pop/work-entry/Client.tsx
// POP 공정실적등록(N)_evdm (PgmSeq 2003741) 웹 재현 — 1단계: 조회 라이브 + 쓰기 게이트

"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { GroupBox } from "./_components/GroupBox";
import { MessageDialog, type DialogState } from "./_components/MessageDialog";
import {
  ZoneGrid,
  PlanGrid,
  ProcGrid,
  WorkerSelectGrid,
  ProcWorkerGrid,
} from "./_components/grids";
import {
  usePopQueryEnv,
  useFactUnitsQuery,
  useZonesQuery,
  useWorkersQuery,
  usePlansQuery,
  useProcsQuery,
  useProcWorkersQuery,
} from "./_hooks/usePopWorkEntryQueries";
import {
  DEFAULT_FACT_UNIT,
  defaultDateRange,
  MSG,
} from "./_lib/constants";
import {
  postWorkSave,
  postWorkerDelete,
  type ProcContextPayload,
  type WriteResult,
} from "./_lib/api";
import { PbomModal, ProcStatusModal } from "./_components/popups";
import {
  ProcErrorModal,
  TimeEditModal,
  DownTimeModal,
} from "./_components/dialogs";
import { MultiWorkModal } from "./_components/MultiWorkModal";
import type { PlanRow, ProcRow, ProcWorkerRow } from "./_lib/types";
import { useT } from "./_lib/terms";
import { useLine } from "./_lib/line";

type PopupState =
  | { type: "pbom" }
  | { type: "procStatus" }
  | { type: "procError"; workers: ProcWorkerRow[] }
  | { type: "timeEdit"; worker: ProcWorkerRow }
  | { type: "downtime" }
  | { type: "multi" }
  | null;

const BTN_CLS =
  "h-[56px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-3 text-[15px] font-bold text-[#1b2430] shadow-sm hover:from-[#f2f6fb] hover:to-[#cfd6de] active:translate-y-px";
const FILTER_LABEL_CLS = "shrink-0 text-[13px] font-bold text-[#333c48]";
const FILTER_INPUT_CLS =
  "h-[26px] border border-[#9aa3ae] bg-[#eaf3fb] px-1.5 text-[13px] outline-none focus:bg-white";

function toDateInput(ymd: string): string {
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
}
function fromDateInput(v: string): string {
  return v.replaceAll("-", "");
}

export default function PopWorkEntryClient() {
  const t = useT();
  const line = useLine(); // 라인 전용 페이지면 프로파일, 통합 페이지면 null
  const { apiBase, isHidden } = usePopQueryEnv();

  // 생산사업장 (기본 ATT=4, 콤보로 전환 가능 — 원화면 cmbSet). 라인 전용 페이지는 프로파일로 고정.
  const initialFactUnit = line?.factUnit ?? DEFAULT_FACT_UNIT;
  const [factUnit, setFactUnit] = useState<number>(initialFactUnit);
  const atMode = factUnit === DEFAULT_FACT_UNIT; // AT 모드: 제품명/제작Lot + 수량 표시

  // 검색 필터 (원화면 작업정보 영역)
  const [{ startDate, endDate }] = useState(() => defaultDateRange(initialFactUnit));
  const [dateFrom, setDateFrom] = useState(startDate);
  const [dateTo, setDateTo] = useState(endDate);
  const [shopCode, setShopCode] = useState<number>(0);
  const [modelNameFilter, setModelNameFilter] = useState("");
  const [procNameFilter, setProcNameFilter] = useState("");
  const [prodPlanNoInput, setProdPlanNoInput] = useState("");
  const [prodPlanNo, setProdPlanNo] = useState("");

  // 선택 상태 (SS1/SS6/SS3/SS2/SS5)
  const [selectedZoneSeq, setSelectedZoneSeq] = useState<number | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PlanRow | null>(null);
  const [selectedProc, setSelectedProc] = useState<ProcRow | null>(null);
  const [workerSel, setWorkerSel] = useState<Set<string>>(new Set());
  const [procWorkerSel, setProcWorkerSel] = useState<Set<string>>(new Set());
  const [actualQtyOverride, setActualQtyOverride] = useState<
    Record<string, string>
  >({});
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [popup, setPopup] = useState<PopupState>(null);

  const showMessage = (message: string, title?: string) =>
    setDialog({ title, message });
  const confirmDialog = (message: string, onYes: () => void) =>
    setDialog({ message, confirm: true, onYes });

  // 데이터
  const factUnitsQ = useFactUnitsQuery(apiBase);
  const zonesQ = useZonesQuery(factUnit, apiBase, line?.key);
  const workersQ = useWorkersQuery(factUnit, apiBase, line?.key);
  const plansQ = usePlansQuery(
    {
      factUnit,
      procLocSeq: selectedZoneSeq,
      startDate: dateFrom,
      endDate: dateTo,
      prodPlanNo,
    },
    apiBase,
    isHidden,
  );
  const procsQ = useProcsQuery(
    {
      factUnit,
      procLocSeq: selectedZoneSeq,
      prodPlanSeq: selectedPlan?.ProdPlanSeq ?? null,
    },
    apiBase,
  );
  const procWorkersQ = useProcWorkersQuery(
    {
      factUnit,
      prodPlanSeq: selectedProc?.ProdPlanSeq ?? null,
      procTypeSeq: selectedProc?.ProcTypeSeq ?? null,
      procSeq: selectedProc?.ProcSeq ?? null,
    },
    apiBase,
  );

  const zones = useMemo(() => {
    const all = zonesQ.data ?? [];
    return shopCode === 0 ? all : all.filter((z) => z.ShopCode === shopCode);
  }, [zonesQ.data, shopCode]);

  const shops = useMemo(() => {
    const seen = new Map<number, string>();
    for (const z of zonesQ.data ?? []) seen.set(z.ShopCode, z.Shop);
    return [...seen.entries()];
  }, [zonesQ.data]);

  const plans = useMemo(() => {
    const all = plansQ.data ?? [];
    const f = modelNameFilter.trim();
    return f ? all.filter((p) => (p.ModelName ?? "").includes(f)) : all;
  }, [plansQ.data, modelNameFilter]);

  const procs = useMemo(() => {
    const all = procsQ.data ?? [];
    const f = procNameFilter.trim();
    return f ? all.filter((p) => (p.ProcName ?? "").includes(f)) : all;
  }, [procsQ.data, procNameFilter]);

  const procWorkers = procWorkersQ.data ?? [];

  // 선택 요약 라벨 (aKEditLabel85, FontSize 22)
  const summaryLabel = selectedProc
    ? [
        selectedProc.ModelName,
        selectedProc.SerialNo,
        selectedProc.ProcTypeName,
        selectedProc.ProcName,
      ]
        .map((v) => v ?? "")
        .join(" / ")
    : "";

  // --- 인터랙션 (원화면 메서드 매핑) ---

  // 원화면 cmbSet: 사업부 전환 → 하위 초기화 + 기간 기본값 재설정
  const onChangeFactUnit = (next: number) => {
    setFactUnit(next);
    setShopCode(0);
    setSelectedZoneSeq(null);
    setSelectedPlan(null);
    setSelectedProc(null);
    setWorkerSel(new Set());
    setProcWorkerSel(new Set());
    setActualQtyOverride({});
    const range = defaultDateRange(next);
    setDateFrom(range.startDate);
    setDateTo(range.endDate);
  };

  const onSelectZone = (seq: number) => {
    // SS1Click_New: 하위 초기화 + 생산계획 재조회
    setSelectedZoneSeq(seq);
    setSelectedPlan(null);
    setSelectedProc(null);
    setProcWorkerSel(new Set());
    setActualQtyOverride({});
  };

  const onSelectPlan = (row: PlanRow) => {
    // SS6Click: 공정 목록 조회
    setSelectedPlan(row);
    setSelectedProc(null);
    setProcWorkerSel(new Set());
  };

  const onSelectProc = (row: ProcRow) => {
    // SS3Click: 요약 라벨 + 투입 작업자 조회
    setSelectedProc(row);
    setProcWorkerSel(new Set());
  };

  const onActualQtyChange = (row: ProcRow, value: string) => {
    const key = `${row.ProcTypeSeq}-${row.ProcSeq}`;
    setActualQtyOverride((prev) => ({ ...prev, [key]: value }));
    // chgActualQty: 실적수량 > 계획수량 경고
    const n = Number(value);
    if (Number.isFinite(n) && row.PlannedQty != null && n > row.PlannedQty) {
      setDialog({ message: MSG.QTY_OVER_PLAN });
    }
  };

  const currentActualQty = (row: ProcRow): number => {
    const key = `${row.ProcTypeSeq}-${row.ProcSeq}`;
    const v = actualQtyOverride[key];
    const n = v != null ? Number(v) : (row.ActualQty ?? 0);
    return Number.isFinite(n) ? n : 0;
  };

  const selectedProcWorkers = () =>
    procWorkers.filter((w) =>
      procWorkerSel.has(`${w.WorkSeq}-${w.WorkSerl}-${w.EmpSerl}`),
    );

  // ---- 쓰기 실행 공통 (원화면 K-WF 결과 처리 재현) ----
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  const refreshAfterWrite = () => {
    void queryClient.invalidateQueries({ queryKey: ["popWorkEntryPlans"] });
    void queryClient.invalidateQueries({ queryKey: ["popWorkEntryProcs"] });
    void queryClient.invalidateQueries({
      queryKey: ["popWorkEntryProcWorkers"],
    });
    // Lua Btn_* 마무리: SS2/SS5 선택 해제
    setWorkerSel(new Set());
    setProcWorkerSel(new Set());
  };

  const runWrite = async (
    title: string,
    exec: () => Promise<WriteResult>,
    successMessage?: string,
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await exec();
      const errs = result.rows
        .filter((r) => Number(r.Status ?? 0) !== 0)
        .map((r) => r.Result ?? "")
        .filter(Boolean);
      if (!result.ok || errs.length) {
        // Lua: Status != 0 행의 Result를 모아 MessageBox
        setDialog({ title, message: errs.join("\n") || "저장에 실패했습니다." });
      } else if (successMessage) {
        setDialog({ title, message: successMessage });
      }
      refreshAfterWrite();
    } catch (err) {
      setDialog({
        title,
        message: err instanceof Error ? err.message : "요청 실패",
      });
    } finally {
      setBusy(false);
    }
  };

  const procPayload = (row: ProcRow): ProcContextPayload => ({
    factUnit: row.FactUnit,
    prodPlanSeq: row.ProdPlanSeq,
    poPProcSeq: row.PoPProcSeq,
    procTypeSeq: row.ProcTypeSeq,
    procSeq: row.ProcSeq,
    procName: row.ProcName ?? "",
    workSeq: row.WorkSeq ?? 0,
    actualQty: currentActualQty(row),
  });

  /** SS2 목록에서 empSeq → {deptSeq, empName} */
  const workerInfoMap = useMemo(() => {
    const map = new Map<number, { deptSeq: number; empName: string }>();
    for (const r of workersQ.data ?? []) {
      if (r.LeftEmpSeq != null)
        map.set(r.LeftEmpSeq, {
          deptSeq: r.LeftDeptSeq ?? 0,
          empName: r.LeftEmpName ?? "",
        });
      if (r.RightEmpSeq != null)
        map.set(r.RightEmpSeq, {
          deptSeq: r.RightDeptSeq ?? 0,
          empName: r.RightEmpName ?? "",
        });
    }
    return map;
  }, [workersQ.data]);

  // Btn_Start: 수량합 검증 → 작업자 선택 검증 → Check→ATSave→IndividualSave
  const onStart = () => {
    if (!selectedProc) {
      setDialog({ message: "공정을 선택하여 주시기 바랍니다." });
      return;
    }
    const plan = selectedProc.PlannedQty ?? 0;
    const com = selectedProc.CompletedQty ?? 0;
    const act = currentActualQty(selectedProc);
    if (act + com > plan) {
      setDialog({ message: MSG.QTY_SUM_OVER_PLAN });
      return;
    }
    if (workerSel.size === 0) {
      setDialog({ message: MSG.SELECT_WORKER });
      return;
    }
    const workers = [...workerSel].map((k) => {
      const empSeq = Number(k);
      const info = workerInfoMap.get(empSeq);
      return { empSeq, deptSeq: info?.deptSeq ?? 0, empName: info?.empName ?? "" };
    });
    void runWrite("시작", () =>
      postWorkSave(
        { action: "start", proc: procPayload(selectedProc), workers },
        apiBase,
      ),
    );
  };

  // Btn_End: 미시작 검증 → 수량합 검증 → 종료 저장
  const onEnd = () => {
    if (!selectedProc || !selectedProc.WorkSeq) {
      setDialog({ message: MSG.END_NOT_STARTED });
      return;
    }
    const plan = selectedProc.PlannedQty ?? 0;
    const com = selectedProc.CompletedQty ?? 0;
    const act = currentActualQty(selectedProc);
    if (act + com > plan) {
      setDialog({ message: MSG.QTY_SUM_OVER_PLAN });
      return;
    }
    void runWrite(
      "종료",
      () =>
        postWorkSave({ action: "end", proc: procPayload(selectedProc) }, apiBase),
      // Lua Btn_End #8 고정 안내
      "멀티작업 진행중인 건은 제외하고 종료합니다.",
    );
  };

  // PEOut: 투입 작업자 선택 검증 → 공정이상 팝업 (2003747)
  const onProcError = () => {
    if (procWorkerSel.size === 0) {
      setDialog({ message: MSG.SELECT_PROC_WORKER });
      return;
    }
    if (!selectedProc) {
      setDialog({ message: "공정을 선택하여 주시기 바랍니다." });
      return;
    }
    setPopup({ type: "procError", workers: selectedProcWorkers() });
  };

  // Btn_Del: 투입 작업자 선택 검증 → StopSave(State='Del')→IndividualSave
  const onDelete = () => {
    if (procWorkerSel.size === 0 || !selectedProc) {
      setDialog({ message: MSG.SELECT_PROC_WORKER });
      return;
    }
    const rows = procWorkers.filter((w) =>
      procWorkerSel.has(`${w.WorkSeq}-${w.WorkSerl}-${w.EmpSerl}`),
    );
    void runWrite("실적삭제", () =>
      postWorkerDelete(
        {
          proc: procPayload(selectedProc),
          workers: rows.map((w) => ({
            workSeq: w.WorkSeq,
            workSerl: w.WorkSerl,
            empSeq: w.EmpSeq,
            empSerl: w.EmpSerl,
            workingDate: (w.WorkingDate ?? "").trim() || undefined,
            workingHourFr: (w.WorkingHourFr ?? "").trim() || undefined,
            workingHourTo: (w.WorkingHourTo ?? "").trim() || undefined,
            actualQty: w.ActualQty ?? undefined,
          })),
        },
        apiBase,
      ),
    );
  };

  const toggleWorker = (empSeq: number) =>
    setWorkerSel((prev) => {
      const next = new Set(prev);
      const k = String(empSeq);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  const toggleProcWorker = (key: string) =>
    setProcWorkerSel((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const applyProdPlanNo = () => setProdPlanNo(prodPlanNoInput.trim());

  return (
    <div
      className="flex h-screen flex-col gap-1.5 overflow-hidden bg-[#e6e9ee] p-1.5"
      style={{
        fontFamily:
          "'돋움', Dotum, '굴림', Gulim, 'Malgun Gothic', sans-serif",
      }}
    >
      {/* 상단 타이틀 바 */}
      <div className="flex shrink-0 items-center gap-3 rounded border border-[#78838f] border-t-2 border-t-[#008D62] bg-white px-3 py-1.5">
        <h1 className="text-[15px] font-bold leading-[1.2] text-[#18202b]">
          {line ? line.title : t("POP 공정실적등록(N)_evdm")}
        </h1>
        {/* 배지 채움색 #5cb85c 는 흰 글자 대비 2.48 로 미달이었다(KSDS §2.3.5 흡수표).
            --ks-success(#1a7a4a)로 올리면 5.35 로 통과한다. */}
        <span className="rounded-sm bg-[#1a7a4a] px-2 py-0.5 text-[11px] font-bold text-white">
          실적등록 활성
        </span>
        {/* 헤더가 밝아졌으므로 on-dark 보조색(#c8d6e8, 흰 배경 대비 1.6)을 SUB 로 바꾼다 */}
        <span className="ml-auto text-[11px] font-semibold text-[#5c6675]">
          {busy ? "저장 중… · " : ""}
          {isHidden ? "자동갱신 일시정지" : t("생산계획 5초 자동갱신")}
          {plansQ.isFetching ? " · 갱신중…" : ""}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 gap-1.5">
        {/* 좌: 작업장(구역) */}
        <GroupBox title="작업장(구역)" className="w-[268px] shrink-0">
          {zonesQ.isError ? (
            <p className="p-3 text-[12px] text-[#c22]">작업구역 로딩 실패</p>
          ) : (
            <ZoneGrid
              rows={zones}
              selectedSeq={selectedZoneSeq}
              onSelect={(z) => onSelectZone(z.ProcLocSeq)}
              loading={zonesQ.isLoading}
            />
          )}
        </GroupBox>

        {/* 중앙: 작업정보 + 그리드 + 버튼 */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
          <GroupBox title="작업정보" className="shrink-0">
            <div className="flex flex-col gap-1.5 p-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <button
                  type="button"
                  onClick={() => zonesQ.refetch()}
                  className={`${BTN_CLS} h-[54px] w-[132px] text-[14px]`}
                >
                  {t("전체 작업구역 조회")}
                </button>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>{t("생산사업장")}</span>
                  {line ? (
                    <span
                      className="inline-flex h-[26px] items-center gap-1.5 border border-[#9aa3ae] bg-[#f2f4f7] px-2 text-[13px] font-bold text-[#12325e]"
                      title="이 페이지는 사업장이 고정되어 있습니다"
                    >
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="#5b6470" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <rect x="3" y="7" width="10" height="7" rx="1" />
                        <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
                      </svg>
                      {line.label}
                    </span>
                  ) : (
                    <select
                      className={`${FILTER_INPUT_CLS} w-[110px] bg-white`}
                      value={factUnit}
                      onChange={(e) => onChangeFactUnit(Number(e.target.value))}
                    >
                      {(factUnitsQ.data ?? [{ FactUnit: 4, FactUnitName: "ATT" }]).map((f) => (
                        <option key={f.FactUnit} value={f.FactUnit}>
                          {f.FactUnitName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>{t("워크센터")}</span>
                  <select
                    className={`${FILTER_INPUT_CLS} w-[150px]`}
                    value={shopCode}
                    onChange={(e) => setShopCode(Number(e.target.value))}
                  >
                    <option value={0}></option>
                    {shops.map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>{t("제품명")}</span>
                  <input
                    className={`${FILTER_INPUT_CLS} w-[140px]`}
                    value={modelNameFilter}
                    onChange={(e) => setModelNameFilter(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>{t("공정")}</span>
                  <input
                    className={`${FILTER_INPUT_CLS} w-[140px]`}
                    value={procNameFilter}
                    onChange={(e) => setProcNameFilter(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>{t("생산계획번호")}</span>
                  <input
                    className={`${FILTER_INPUT_CLS} w-[150px] bg-white`}
                    value={prodPlanNoInput}
                    onChange={(e) => setProdPlanNoInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && applyProdPlanNo()}
                    onBlur={applyProdPlanNo}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>{t("생산계획시작일")}</span>
                  <input
                    type="date"
                    className={`${FILTER_INPUT_CLS} w-[132px] bg-white`}
                    value={toDateInput(dateFrom)}
                    onChange={(e) => setDateFrom(fromDateInput(e.target.value))}
                  />
                  <span className={FILTER_LABEL_CLS}>~</span>
                  <input
                    type="date"
                    className={`${FILTER_INPUT_CLS} w-[132px] bg-white`}
                    value={toDateInput(dateTo)}
                    onChange={(e) => setDateTo(fromDateInput(e.target.value))}
                  />
                </div>
              </div>
              {/* 선택 요약 라벨 (aKEditLabel85) */}
              <div className="h-[38px] truncate text-[22px] font-bold leading-[38px] text-[#12325e]">
                {summaryLabel}
              </div>
            </div>
          </GroupBox>

          <div className="flex min-h-0 flex-1 gap-1.5">
            <div className="min-h-0 w-[44%] border border-[#b6bcc4] bg-white">
              {plansQ.isError ? (
                <p className="p-3 text-[12px] text-[#c22]">생산계획 로딩 실패</p>
              ) : (
                <PlanGrid
                  atMode={atMode}
                  rows={plans}
                  selectedSeq={selectedPlan?.ProdPlanSeq ?? null}
                  onSelect={onSelectPlan}
                  loading={plansQ.isLoading}
                />
              )}
            </div>
            <div className="min-h-0 min-w-0 flex-1 border border-[#b6bcc4] bg-white">
              {procsQ.isError ? (
                <p className="p-3 text-[12px] text-[#c22]">공정 로딩 실패</p>
              ) : (
                <ProcGrid
                  atMode={atMode}
                  rows={procs}
                  selectedKey={
                    selectedProc
                      ? `${selectedProc.ProcTypeSeq}-${selectedProc.ProcSeq}`
                      : null
                  }
                  onSelect={onSelectProc}
                  actualQtyOverride={actualQtyOverride}
                  onActualQtyChange={onActualQtyChange}
                  loading={procsQ.isLoading}
                />
              )}
            </div>
          </div>

          {/* 하단 버튼 바 (원화면 GridCanvasC12) */}
          <div className="flex shrink-0 items-center gap-2 border border-[#b6bcc4] bg-white px-2 py-2">
            <button type="button" className={`${BTN_CLS} w-[110px] text-[17px]`} onClick={onStart}>
              {t("시작")}
            </button>
            <button type="button" className={`${BTN_CLS} w-[110px] text-[17px]`} onClick={onEnd}>
              {t("종료")}
            </button>
            <button type="button" className={`${BTN_CLS} w-[112px]`} onClick={onProcError}>
              {t("공정이상/해제")}
            </button>
            <button
              type="button"
              className={`${BTN_CLS} w-[112px] text-[13px]`}
              onClick={() => setPopup({ type: "downtime" })}
            >
              {t("비가동(생산외)")}
            </button>
            <button type="button" className={`${BTN_CLS} w-[104px]`} onClick={onDelete}>
              {t("실적삭제")}
            </button>
            <button
              type="button"
              className={`${BTN_CLS} w-[104px] text-[13px]`}
              onClick={() => setPopup({ type: "procStatus" })}
            >
              {t("공정진행현황")}
            </button>
            <button
              type="button"
              className={`${BTN_CLS} w-[116px] text-[14px]`}
              onClick={() => setPopup({ type: "multi" })}
            >
              {t("멀티작업관리")}
            </button>
            <div className="ml-auto flex flex-col gap-1">
              <button
                type="button"
                className={`${BTN_CLS} h-[26px] w-[110px] text-[13px]`}
                onClick={() => {
                  if (!selectedProc) {
                    showMessage("공정을 선택하여 주시기 바랍니다.");
                    return;
                  }
                  setPopup({ type: "pbom" });
                }}
              >
                {t("부품목록")}
              </button>
              <button
                type="button"
                className={`${BTN_CLS} h-[26px] w-[110px] text-[13px]`}
                onClick={() => showMessage("도면 조회는 ERP 클라이언트에서만 지원됩니다.", "도면")}
              >
                {t("도면")}
              </button>
            </div>
          </div>
        </div>

        {/* 우: 작업자 선택 + 투입 작업자 */}
        <div className="flex w-[336px] shrink-0 flex-col gap-1.5">
          <GroupBox title="작업자 선택" className="min-h-0 flex-[3]">
            {line && workersQ.data ? (
              <p className="border-b border-[#d7dbe0] bg-[#fbfcfd] px-2 py-0.5 text-right text-[11px] text-[#5b6470]">
                {line.label} 작업자{" "}
                {workersQ.data.reduce((n, r) => n + (r.RightEmpSeq != null ? 2 : 1), 0)}명
              </p>
            ) : null}
            {workersQ.isError ? (
              <p className="p-3 text-[12px] text-[#c22]">작업자 로딩 실패</p>
            ) : (
              <WorkerSelectGrid
                rows={workersQ.data ?? []}
                selected={workerSel}
                onToggle={toggleWorker}
                loading={workersQ.isLoading}
              />
            )}
          </GroupBox>
          <GroupBox title="투입 작업자" className="min-h-0 flex-[2]">
            {procWorkersQ.isError ? (
              <p className="p-3 text-[12px] text-[#c22]">투입 작업자 로딩 실패</p>
            ) : (
              <ProcWorkerGrid
                rows={procWorkers}
                selected={procWorkerSel}
                onToggle={toggleProcWorker}
                onRowDoubleClick={(w) => {
                  if (!selectedProc) return;
                  setPopup({ type: "timeEdit", worker: w });
                }}
                loading={procWorkersQ.isLoading}
              />
            )}
          </GroupBox>
        </div>
      </div>

      {popup?.type === "pbom" && selectedProc ? (
        <PbomModal proc={selectedProc} apiBase={apiBase} onClose={() => setPopup(null)} />
      ) : null}
      {popup?.type === "procStatus" ? (
        <ProcStatusModal factUnit={factUnit} apiBase={apiBase} onClose={() => setPopup(null)} />
      ) : null}
      {popup?.type === "procError" && selectedProc ? (
        <ProcErrorModal
          proc={selectedProc}
          workers={popup.workers}
          apiBase={apiBase}
          onDone={refreshAfterWrite}
          onClose={() => setPopup(null)}
          showMessage={showMessage}
        />
      ) : null}
      {popup?.type === "timeEdit" && selectedProc ? (
        <TimeEditModal
          proc={selectedProc}
          worker={popup.worker}
          apiBase={apiBase}
          onDone={refreshAfterWrite}
          onClose={() => setPopup(null)}
          showMessage={showMessage}
        />
      ) : null}
      {popup?.type === "downtime" ? (
        <DownTimeModal
          factUnit={factUnit}
          workers={[...workerSel].map((k) => {
            const empSeq = Number(k);
            const info = workerInfoMap.get(empSeq);
            return { empSeq, deptSeq: info?.deptSeq ?? 0, empName: info?.empName ?? "" };
          })}
          apiBase={apiBase}
          onClose={() => setPopup(null)}
          showMessage={showMessage}
        />
      ) : null}
      {popup?.type === "multi" ? (
        <MultiWorkModal
          factUnit={factUnit}
          zones={zonesQ.data ?? []}
          workerPairs={workersQ.data ?? []}
          apiBase={apiBase}
          onClose={() => {
            setPopup(null);
            refreshAfterWrite();
          }}
          showMessage={showMessage}
          confirm={confirmDialog}
        />
      ) : null}
      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}

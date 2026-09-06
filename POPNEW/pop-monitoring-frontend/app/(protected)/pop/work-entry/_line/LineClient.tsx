// app/(protected)/pop/work-entry/_line/LineClient.tsx
// 라인 전용 페이지(fe/cp-assy/cp-fab/rd/at) 프레젠테이션 컴포넌트.
// 디자인 정본: scratchpad/design/R3-Line.dc.html(CP/FE/RD) · R3-AT.dc.html(AT)
//
// ../Client.tsx(통합 페이지 /pop/work-entry, /pop/order-entry)는 이 파일이 존재해도 전혀
// 건드리지 않는다 — 상태·핸들러·검증 메시지·쓰기 API 호출은 그 파일과 같은 로직을
// (같은 훅/타입/상수/컴포넌트를 그대로 import 해) 다시 구성한 것이며, 표현(레이아웃·색·
// 타이포)만 새로 그렸다. 쓰기 경로·검증 메시지·게이트는 한 글자도 바꾸지 않았다.
//
// 통합 페이지와의 의도적인 차이 2가지:
//   1) 필터에서 "공정명"·"생산계획번호" 입력을 뺐다(목업 §조회조건 — 라인 페이지는 그 2종이 없다).
//   2) 생산계획 5초 자동 갱신을 끈다(사용자 지시) — usePlansQuery의 세 번째 인자(isHidden 자리)에
//      항상 true를 넘겨 refetchInterval을 항상 false로 만든다. 표준 훅(usePopWorkEntryQueries.ts)은
//      건드리지 않고, 훅이 이미 제공하는 스위치를 그대로 재사용한 것이다.
//
// 선택 요약 라벨(작업정보 카드)은 목업에서 내용 구성이 바뀌었다 — 기존(통합 페이지)은
// "선택된 공정"의 기종/호기/공정흐름/공정명을 보여주지만, 이 라인 페이지는 목업 그대로
// "선택된 작업구역명 / 생산계획번호 / 기종(또는 제품명) / 호기"를 보여준다(공정 선택 전에도
// 구역+계획만 고르면 채워진다). 통합 페이지의 summaryLabel 로직은 바꾸지 않았다 — 이 파일에
// 새로 옮겨 적은 것뿐이다.

"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLine } from "../_lib/line";
import {
  usePopQueryEnv,
  useZonesQuery,
  useWorkersQuery,
  usePlansQuery,
  useProcsQuery,
  useProcWorkersQuery,
} from "../_hooks/usePopWorkEntryQueries";
import { DEFAULT_FACT_UNIT, defaultDateRange, MSG } from "../_lib/constants";
import {
  postWorkSave,
  postWorkerDelete,
  type ProcContextPayload,
  type WriteResult,
} from "../_lib/api";
import type { PlanRow, ProcRow, ProcWorkerRow } from "../_lib/types";
import { MessageDialog, type DialogState } from "../_components/MessageDialog";
import { PbomModal, ProcStatusModal } from "../_components/popups";
import { ProcErrorModal, TimeEditModal, DownTimeModal } from "../_components/dialogs";
import { MultiWorkModal } from "../_components/MultiWorkModal";
import {
  ZoneGridLine,
  WorkerSelectGridLine,
  ProcWorkerGridLine,
  PlanGridLine,
  ProcGridLine,
} from "./lineGrids";
import {
  CARD,
  CARD_ACCENT,
  CARD_HEADER,
  SECTION_BAR,
  SECTION_TITLE,
  HINT,
  CTL,
  CTL_LOCK,
  CTL_PLACEHOLDER,
  FIELD_LABEL,
  BTN_PRIMARY_FILTER,
  BTN_BASE,
  BTN_PRIMARY_ACTION,
  TYPE,
  SUMMARY_TEXT,
  SUB,
  WARN,
  CI_TEXT,
  LOAD_ERROR,
  HEADER_TEXT,
} from "./lineTheme";

const LOAD_ERROR_CLS = "p-3 text-[12px] font-semibold";

type PopupState =
  | { type: "pbom" }
  | { type: "procStatus" }
  | { type: "procError"; workers: ProcWorkerRow[] }
  | { type: "timeEdit"; worker: ProcWorkerRow }
  | { type: "downtime" }
  | { type: "multi" }
  | null;

/** YYYYMMDD <-> input[type=date] 값 변환 — ../Client.tsx의 동명 헬퍼와 동일 로직(중복은 이 2개뿐) */
function toDateInput(ymd: string): string {
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
}
function fromDateInput(v: string): string {
  return v.replaceAll("-", "");
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className={SECTION_TITLE}>
      <span className={SECTION_BAR} aria-hidden />
      {children}
    </h2>
  );
}

function Card({
  accent,
  className = "",
  style,
  children,
}: {
  accent?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <section className={`${CARD} ${accent ? CARD_ACCENT : ""} ${className}`} style={style}>
      {children}
    </section>
  );
}

function LockIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke={HEADER_TEXT}
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="3" y="7" width="10" height="7" rx="1" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

export default function LineClient() {
  const line = useLine();
  if (!line) {
    // 이 컴포넌트는 반드시 LineProvider(라인 전용 page.tsx 5개) 안에서만 렌더된다.
    throw new Error("LineClient는 LineProvider 내부에서만 사용할 수 있습니다.");
  }

  const { apiBase } = usePopQueryEnv();
  const factUnit = line.factUnit; // 라인 페이지는 사업장이 고정 — 콤보 없음(목업 §조회조건)
  const atMode = factUnit === DEFAULT_FACT_UNIT;

  const [{ startDate, endDate }] = useState(() => defaultDateRange(factUnit));
  const [dateFrom, setDateFrom] = useState(startDate);
  const [dateTo, setDateTo] = useState(endDate);
  const [shopCode, setShopCode] = useState<number>(0);
  const [modelNameFilter, setModelNameFilter] = useState("");

  const [selectedZoneSeq, setSelectedZoneSeq] = useState<number | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PlanRow | null>(null);
  const [selectedProc, setSelectedProc] = useState<ProcRow | null>(null);
  const [workerSel, setWorkerSel] = useState<Set<string>>(new Set());
  const [procWorkerSel, setProcWorkerSel] = useState<Set<string>>(new Set());
  const [actualQtyOverride, setActualQtyOverride] = useState<Record<string, string>>({});
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [popup, setPopup] = useState<PopupState>(null);

  const showMessage = (message: string, title?: string) => setDialog({ title, message });
  const confirmDialog = (message: string, onYes: () => void) =>
    setDialog({ message, confirm: true, onYes });

  // 데이터 조회 — 전부 통합 페이지와 동일한 훅 재사용
  const zonesQ = useZonesQuery(factUnit, apiBase, line.key);
  const workersQ = useWorkersQuery(factUnit, apiBase, line.key);
  const plansQ = usePlansQuery(
    {
      factUnit,
      procLocSeq: selectedZoneSeq,
      startDate: dateFrom,
      endDate: dateTo,
      line: line.key, // 결함2 — 백엔드가 계획별 HasProcError를 덧붙이게 한다(resolvePlanStatus)
    },
    apiBase,
    true, // 라인 페이지는 5초 자동 갱신을 끈다(사용자 지시) — usePlansQuery의 isHidden 자리를 항상 true로 고정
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

  const procs = procsQ.data ?? [];
  const procWorkers = procWorkersQ.data ?? [];

  // 선택 요약 라벨 — 목업 구성: [작업구역명] / [계획번호] / [기종] / [호기](AT는 호기 없음)
  const zoneName = zones.find((z) => z.ProcLocSeq === selectedZoneSeq)?.ProcLocName ?? "";
  const summaryLabel =
    selectedZoneSeq != null && selectedPlan
      ? [zoneName, selectedPlan.ProdPlanNo, selectedPlan.ModelName, atMode ? null : selectedPlan.SerialNo]
          .filter((v): v is string => Boolean(v))
          .join(" / ")
      : "";

  // --- 인터랙션 (원화면 메서드 매핑 — ../Client.tsx와 동일 로직) ---

  const onSelectZone = (seq: number) => {
    setSelectedZoneSeq(seq);
    setSelectedPlan(null);
    setSelectedProc(null);
    setProcWorkerSel(new Set());
    setActualQtyOverride({});
  };

  const onSelectPlan = (row: PlanRow) => {
    setSelectedPlan(row);
    setSelectedProc(null);
    setProcWorkerSel(new Set());
  };

  const onSelectProc = (row: ProcRow) => {
    setSelectedProc(row);
    setProcWorkerSel(new Set());
  };

  const onActualQtyChange = (row: ProcRow, value: string) => {
    const key = `${row.ProcTypeSeq}-${row.ProcSeq}`;
    setActualQtyOverride((prev) => ({ ...prev, [key]: value }));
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
    procWorkers.filter((w) => procWorkerSel.has(`${w.WorkSeq}-${w.WorkSerl}-${w.EmpSerl}`));

  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  const refreshAfterWrite = () => {
    void queryClient.invalidateQueries({ queryKey: ["popWorkEntryPlans"] });
    void queryClient.invalidateQueries({ queryKey: ["popWorkEntryProcs"] });
    void queryClient.invalidateQueries({ queryKey: ["popWorkEntryProcWorkers"] });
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
        setDialog({ title, message: errs.join("\n") || "저장에 실패했습니다." });
      } else if (successMessage) {
        setDialog({ title, message: successMessage });
      }
      refreshAfterWrite();
    } catch (err) {
      setDialog({ title, message: err instanceof Error ? err.message : "요청 실패" });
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

  const workerInfoMap = useMemo(() => {
    const map = new Map<number, { deptSeq: number; empName: string }>();
    for (const r of workersQ.data ?? []) {
      if (r.LeftEmpSeq != null)
        map.set(r.LeftEmpSeq, { deptSeq: r.LeftDeptSeq ?? 0, empName: r.LeftEmpName ?? "" });
      if (r.RightEmpSeq != null)
        map.set(r.RightEmpSeq, { deptSeq: r.RightDeptSeq ?? 0, empName: r.RightEmpName ?? "" });
    }
    return map;
  }, [workersQ.data]);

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
      postWorkSave({ action: "start", proc: procPayload(selectedProc), workers }, apiBase),
    );
  };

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
      () => postWorkSave({ action: "end", proc: procPayload(selectedProc) }, apiBase),
      "멀티작업 진행중인 건은 제외하고 종료합니다.",
    );
  };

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

  return (
    <div className="flex h-screen flex-col gap-2 overflow-hidden bg-[#eef2f7] p-2">
      {/* 타이틀 바 */}
      <Card accent className="shrink-0 flex-row items-center gap-3 px-3 py-2">
        <h1 className={TYPE.T5}>{line.title}</h1>
        <span
          className="rounded-full border px-3 py-1 text-[11px] font-semibold"
          style={{ borderColor: CI_TEXT, color: CI_TEXT }}
        >
          실적등록 활성
        </span>
        <span className={`ml-auto ${HINT}`}>{busy ? "저장 중…" : "현장 단말 · 로그인 없음"}</span>
      </Card>

      <div className="flex min-h-0 flex-1 gap-2">
        {/* 좌측 280px — 작업구역 5 : 작업자 선택 3 : 투입 작업자 2 */}
        <div className="flex w-[280px] shrink-0 flex-col gap-2">
          <Card className="min-h-0" style={{ flex: "5 0 0" }}>
            <div className={CARD_HEADER}>
              <SectionTitle>작업장(구역)</SectionTitle>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {zonesQ.isError ? (
                <p className={LOAD_ERROR_CLS} style={{ color: LOAD_ERROR }}>작업구역 로딩 실패</p>
              ) : (
                <ZoneGridLine
                  rows={zones}
                  selectedSeq={selectedZoneSeq}
                  onSelect={(z) => onSelectZone(z.ProcLocSeq)}
                  loading={zonesQ.isLoading}
                />
              )}
            </div>
          </Card>

          <Card className="min-h-0" style={{ flex: "3 0 0" }}>
            <div className={CARD_HEADER}>
              <SectionTitle>작업자 선택</SectionTitle>
              <span className={`ml-auto ${HINT}`}>
                {line.label} 작업자{" "}
                {(workersQ.data ?? []).reduce((n, r) => n + (r.RightEmpSeq != null ? 2 : 1), 0)}명
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {workersQ.isError ? (
                <p className={LOAD_ERROR_CLS} style={{ color: LOAD_ERROR }}>작업자 로딩 실패</p>
              ) : (
                <WorkerSelectGridLine
                  rows={workersQ.data ?? []}
                  selected={workerSel}
                  onToggle={toggleWorker}
                  loading={workersQ.isLoading}
                />
              )}
            </div>
          </Card>

          <Card className="min-h-0" style={{ flex: "2 0 0" }}>
            <div className={CARD_HEADER}>
              <SectionTitle>투입 작업자</SectionTitle>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {procWorkersQ.isError ? (
                <p className={LOAD_ERROR_CLS} style={{ color: LOAD_ERROR }}>투입 작업자 로딩 실패</p>
              ) : (
                <ProcWorkerGridLine
                  atMode={atMode}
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
            </div>
          </Card>
        </div>

        {/* 중앙 — 작업정보 카드 -> (생산계획 35% <-> 공정 65% 좌우 병치) -> 버튼 바 */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
          <Card accent className="shrink-0">
            <div className={CARD_HEADER}>
              <SectionTitle>작업정보</SectionTitle>
            </div>
            <div className="flex flex-col gap-2 p-2">
              <div className="flex flex-nowrap items-end gap-3">
                <button
                  type="button"
                  onClick={() => zonesQ.refetch()}
                  className={BTN_PRIMARY_FILTER}
                >
                  전체 작업구역 조회
                </button>

                <div className="flex flex-col gap-1">
                  <span className={FIELD_LABEL}>생산사업장</span>
                  <span className={`${CTL} ${CTL_LOCK} w-[132px]`} title="이 페이지는 사업장이 고정되어 있습니다">
                    <LockIcon />
                    {line.label}
                  </span>
                </div>

                {/* 결함1 — zoneSource:'location' 라인(cp-fab/rd)은 EVDM_TPDPOPLocation을 직접
                    조회해 전 구역이 ShopCode=0·Shop=''로 온다(단말 매핑 2000301 미등록).
                    그러면 이 콤보는 위 기본 빈 옵션과 겹치는 빈 옵션 하나만 더 생겨(둘 다
                    value=0, 둘 다 빈 라벨) 어색해지므로 숨긴다. 단말 매핑이 등록돼 'terminal'로
                    되돌리면(sp.util.ts 주석 참고) 이 조건도 함께 지우면 된다. */}
                {line.zoneSource === "terminal" ? (
                  <div className="flex flex-col gap-1">
                    <span className={FIELD_LABEL}>워크센터</span>
                    <div className="relative">
                      <select
                        className={`${CTL} w-[118px] appearance-none pr-6`}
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
                      <span
                        className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-semibold"
                        style={{ color: SUB }}
                      >
                        ▼
                      </span>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col gap-1">
                  <span className={FIELD_LABEL}>{atMode ? "제품명" : "기종"}</span>
                  <input
                    className={`${CTL} w-[118px] ${modelNameFilter ? "" : CTL_PLACEHOLDER}`}
                    placeholder="전체"
                    value={modelNameFilter}
                    onChange={(e) => setModelNameFilter(e.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className={FIELD_LABEL}>생산계획시작일</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      className={`${CTL} w-[116px]`}
                      value={toDateInput(dateFrom)}
                      onChange={(e) => setDateFrom(fromDateInput(e.target.value))}
                    />
                    <span className="text-[13px] font-bold" style={{ color: SUB }}>
                      ~
                    </span>
                    <input
                      type="date"
                      className={`${CTL} w-[116px]`}
                      value={toDateInput(dateTo)}
                      onChange={(e) => setDateTo(fromDateInput(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              {/* 선택 요약 라벨 */}
              {summaryLabel ? (
                <div className={`h-12 overflow-hidden truncate ${TYPE.T7}`} style={{ color: SUMMARY_TEXT }}>
                  {summaryLabel}
                </div>
              ) : (
                <div className="flex h-12 items-center text-[17px] leading-[1.25]" style={{ color: SUB }}>
                  작업구역과 생산계획을 선택하세요
                </div>
              )}
            </div>
          </Card>

          <div className="flex min-h-0 flex-1 gap-2">
            <Card className="min-h-0 overflow-hidden" style={{ width: "35%" }}>
              {plansQ.isError ? (
                <p className={LOAD_ERROR_CLS} style={{ color: LOAD_ERROR }}>생산계획 로딩 실패</p>
              ) : (
                <PlanGridLine
                  atMode={atMode}
                  rows={plans}
                  selectedSeq={selectedPlan?.ProdPlanSeq ?? null}
                  onSelect={onSelectPlan}
                  loading={plansQ.isLoading}
                />
              )}
            </Card>
            <Card className="min-h-0 min-w-0 flex-1 overflow-hidden">
              {procsQ.isError ? (
                <p className={LOAD_ERROR_CLS} style={{ color: LOAD_ERROR }}>공정 로딩 실패</p>
              ) : (
                <ProcGridLine
                  atMode={atMode}
                  rows={procs}
                  selectedKey={selectedProc ? `${selectedProc.ProcTypeSeq}-${selectedProc.ProcSeq}` : null}
                  onSelect={onSelectProc}
                  actualQtyOverride={actualQtyOverride}
                  onActualQtyChange={onActualQtyChange}
                  loading={procsQ.isLoading}
                />
              )}
            </Card>
          </div>

          {atMode ? (
            <div className="flex shrink-0 items-center gap-1 px-1 text-[11px] font-semibold" style={{ color: WARN }}>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke={WARN}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M12 3l10 18H2L12 3z" />
                <path d="M12 10v4" />
                <circle cx="12" cy="17" r="0.6" fill={WARN} />
              </svg>
              {MSG.QTY_OVER_PLAN} — 초과 입력은 저장 시 차단됩니다(허용 아님).
            </div>
          ) : null}

          {/* 버튼 바 */}
          <Card className="shrink-0 flex-row items-center gap-2 p-1">
            <button
              type="button"
              className={`${BTN_BASE} ${BTN_PRIMARY_ACTION} h-14 w-[158px] ${TYPE.T6}`}
              onClick={onStart}
            >
              시작
            </button>
            <button
              type="button"
              className={`${BTN_BASE} ${BTN_PRIMARY_ACTION} h-14 w-[158px] ${TYPE.T6}`}
              onClick={onEnd}
            >
              종료
            </button>
            <button type="button" className={`${BTN_BASE} h-12 w-[122px] ${TYPE.T4}`} onClick={onProcError}>
              공정이상/해제
            </button>
            <button
              type="button"
              className={`${BTN_BASE} h-12 w-[130px] ${TYPE.T4}`}
              onClick={() => setPopup({ type: "downtime" })}
            >
              비가동(생산외)
            </button>
            <button type="button" className={`${BTN_BASE} h-12 w-[106px] ${TYPE.T4}`} onClick={onDelete}>
              실적삭제
            </button>
            <button
              type="button"
              className={`${BTN_BASE} h-12 w-[118px] ${TYPE.T4}`}
              onClick={() => setPopup({ type: "procStatus" })}
            >
              공정진행현황
            </button>
            <button
              type="button"
              className={`${BTN_BASE} h-12 w-[118px] ${TYPE.T4}`}
              onClick={() => setPopup({ type: "multi" })}
            >
              멀티작업관리
            </button>
            <div className="ml-auto flex w-[108px] flex-col gap-1">
              <button
                type="button"
                className={`${BTN_BASE} h-7 w-[108px] text-[13px] font-bold`}
                onClick={() => {
                  if (!selectedProc) {
                    showMessage("공정을 선택하여 주시기 바랍니다.");
                    return;
                  }
                  setPopup({ type: "pbom" });
                }}
              >
                부품목록
              </button>
              <button
                type="button"
                className={`${BTN_BASE} h-7 w-[108px] text-[13px] font-bold`}
                onClick={() => showMessage("도면 조회는 ERP 클라이언트에서만 지원됩니다.", "도면")}
              >
                도면
              </button>
            </div>
          </Card>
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

// app/(protected)/pop/work-entry/Client.tsx
// POP 공정실적등록(N)_evdm (PgmSeq 2003741) 웹 재현 — 1단계: 조회 라이브 + 쓰기 게이트

"use client";

import { useMemo, useState } from "react";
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
  READ_ONLY_NOTICE,
} from "./_lib/constants";
import type { PlanRow, ProcRow } from "./_lib/types";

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
  const factUnit = DEFAULT_FACT_UNIT; // 4 = ATT (원화면 AT 전용 변형)
  const { apiBase, isHidden } = usePopQueryEnv();

  // 검색 필터 (원화면 작업정보 영역)
  const [{ startDate, endDate }] = useState(() => defaultDateRange());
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

  // 데이터
  const zonesQ = useZonesQuery(factUnit, apiBase);
  const workersQ = useWorkersQuery(factUnit, apiBase);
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

  const readOnlyGate = (action: string) =>
    setDialog({
      title: action,
      message: READ_ONLY_NOTICE,
    });

  const popupGate = (action: string, target: string) =>
    setDialog({
      title: action,
      message: `'${target}' 팝업 화면은 2단계 구현 범위입니다.\n(원화면은 별도 팝업으로 이동)`,
    });

  // Btn_Start: 수량합 검증 → 작업자 선택 검증 → 저장(게이트)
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
    readOnlyGate("시작");
  };

  // Btn_End: 미시작 검증 → 수량합 검증 → 저장(게이트)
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
    readOnlyGate("종료");
  };

  // PEOut: 투입 작업자 선택 검증 → 공정이상 팝업(2단계)
  const onProcError = () => {
    if (procWorkerSel.size === 0) {
      setDialog({ message: MSG.SELECT_PROC_WORKER });
      return;
    }
    popupGate("공정이상/해제", "POP 공정이상입력");
  };

  // Btn_Del: 투입 작업자 선택 검증 → 삭제(게이트)
  const onDelete = () => {
    if (procWorkerSel.size === 0) {
      setDialog({ message: MSG.SELECT_PROC_WORKER });
      return;
    }
    readOnlyGate("실적삭제");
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
      <div className="flex shrink-0 items-center gap-3 border border-[#b6bcc4] bg-[#2e4a6b] px-3 py-1.5">
        <h1 className="text-[15px] font-bold text-white">
          POP 공정실적등록(N)_evdm
        </h1>
        <span className="rounded-sm bg-[#f6c14b] px-2 py-0.5 text-[11px] font-bold text-[#4a3200]">
          읽기 전용 (쓰기 승인 대기)
        </span>
        <span className="ml-auto text-[11px] text-[#c8d6e8]">
          {isHidden ? "자동갱신 일시정지" : "생산계획 5초 자동갱신"}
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
                  전체 작업구역 조회
                </button>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>생산사업장</span>
                  <select className={`${FILTER_INPUT_CLS} w-[110px]`} value={factUnit} disabled>
                    <option value={4}>ATT</option>
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>워크센터</span>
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
                  <span className={FILTER_LABEL_CLS}>제품명</span>
                  <input
                    className={`${FILTER_INPUT_CLS} w-[140px]`}
                    value={modelNameFilter}
                    onChange={(e) => setModelNameFilter(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>공정</span>
                  <input
                    className={`${FILTER_INPUT_CLS} w-[140px]`}
                    value={procNameFilter}
                    onChange={(e) => setProcNameFilter(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>생산계획번호</span>
                  <input
                    className={`${FILTER_INPUT_CLS} w-[150px] bg-white`}
                    value={prodPlanNoInput}
                    onChange={(e) => setProdPlanNoInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && applyProdPlanNo()}
                    onBlur={applyProdPlanNo}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={FILTER_LABEL_CLS}>생산계획시작일</span>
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
              시작
            </button>
            <button type="button" className={`${BTN_CLS} w-[110px] text-[17px]`} onClick={onEnd}>
              종료
            </button>
            <button type="button" className={`${BTN_CLS} w-[112px]`} onClick={onProcError}>
              공정이상/해제
            </button>
            <button
              type="button"
              className={`${BTN_CLS} w-[112px] text-[13px]`}
              onClick={() => popupGate("비가동(생산외)", "POP 비가동입력")}
            >
              비가동(생산외)
            </button>
            <button type="button" className={`${BTN_CLS} w-[104px]`} onClick={onDelete}>
              실적삭제
            </button>
            <button
              type="button"
              className={`${BTN_CLS} w-[104px] text-[13px]`}
              onClick={() => popupGate("공정진행현황", "POP 공정흐름별 완료확인")}
            >
              공정진행현황
            </button>
            <button
              type="button"
              className={`${BTN_CLS} w-[116px] text-[14px]`}
              onClick={() => popupGate("멀티작업관리", "POP 멀티작업관리")}
            >
              멀티작업관리
            </button>
            <div className="ml-auto flex flex-col gap-1">
              <button
                type="button"
                className={`${BTN_CLS} h-[26px] w-[110px] text-[13px]`}
                onClick={() => popupGate("부품목록", "POP 부품목록조회")}
              >
                부품목록
              </button>
              <button
                type="button"
                className={`${BTN_CLS} h-[26px] w-[110px] text-[13px]`}
                onClick={() => popupGate("도면", "도면 조회")}
              >
                도면
              </button>
            </div>
          </div>
        </div>

        {/* 우: 작업자 선택 + 투입 작업자 */}
        <div className="flex w-[336px] shrink-0 flex-col gap-1.5">
          <GroupBox title="작업자 선택" className="min-h-0 flex-[3]">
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
                loading={procWorkersQ.isLoading}
              />
            )}
          </GroupBox>
        </div>
      </div>

      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}

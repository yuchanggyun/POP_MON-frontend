// app/(protected)/pop/proc-flow-manage/Client.tsx
// POP 공정흐름진행관리_evdm (PgmSeq 2003810) 웹 재현.
// 스펙: docs/superpowers/specs/2026-07-07-pop-proc-flow-manage-web-design.md
// 좌: 조회조건 + 생산계획(SS1) + 실적입력(SS2, 편집) / 우: 진행현황(SS3, 공용 크로스탭).
// 쓰기 3종(저장/완료토글/삭제)은 env 게이트(POP_WORKENTRY_WRITE_ENABLED) 뒤 — OFF면 버튼 비활성+배지.

"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchFactUnits,
  fetchProcFlowLookups,
  fetchProcTypeStatus,
} from "../_shared/procFlowApi";
import {
  entryKey,
  entryToPayload,
  fetchEntries,
  fetchPlans,
  fetchWriteStatus,
  postChkDelete,
  postChkSave,
  postChkToggle,
  type EntryPatch,
  type PlanRow,
  type WriteResult,
} from "./_lib/api";
import { EntryGrid } from "./_components/EntryGrid";
import { PlanGrid } from "./_components/PlanGrid";
import { ProgressCrossTab } from "./_components/ProgressCrossTab";
import { FilterBar } from "./_components/FilterBar";
import { CARD_CLS, CARD_HD_CLS, CARD_TITLE_CLS, CARD_SUB_CLS, CARD_CNT_CLS, BTN_SEC } from "./_lib/ui";

const DEFAULT_FACT_UNIT_CPT = 2; // 원화면 기본 생산사업장 CPT (스펙 §0)

export default function ProcFlowManageClient() {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  /* ---------- 조회조건 (draft) ---------- */
  const [factUnit, setFactUnit] = useState(DEFAULT_FACT_UNIT_CPT);
  const [specSeq, setSpecSeq] = useState(0);
  const [modelSeq, setModelSeq] = useState(0);
  const [serialInput, setSerialInput] = useState("");

  // 조회 버튼으로 확정된 파라미터만 쿼리에 반영 (원화면 Qry 버튼 동작)
  const [committed, setCommitted] = useState({
    factUnit: DEFAULT_FACT_UNIT_CPT,
    specSeq: 0,
    modelSeq: 0,
    serialNo: "",
  });

  /* ---------- 그리드 로컬 상태 ---------- */
  const [selectedPlanNo, setSelectedPlanNo] = useState<string | null>(null);
  // 실적입력 편집 패치 (key = ProdPlanSeq-TemplateSeq-ProcTypeSeq). 원본과 병합해 표시.
  const [patches, setPatches] = useState<Map<string, EntryPatch>>(new Map());
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<{ title: string; message: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const queryClient = useQueryClient();

  /* ---------- 조회 쿼리 ---------- */
  const factUnits = useQuery({
    queryKey: ["procFlowManageFactUnits", apiBase],
    queryFn: () => fetchFactUnits(apiBase),
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const lookups = useQuery({
    queryKey: ["procFlowManageLookups", factUnit, specSeq, apiBase],
    queryFn: () => fetchProcFlowLookups({ factUnit, specSeq }, apiBase),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  // 캐스케이드: 상위 조건 변경으로 목록이 갱신되면, 목록에 없는 선택은 해제.
  // useEffect 대신 렌더 중 상태 조정(React 공식 권장 패턴, react-hooks/set-state-in-effect 회피).
  const [prevLookupsData, setPrevLookupsData] = useState(lookups.data);
  if (lookups.data !== prevLookupsData) {
    setPrevLookupsData(lookups.data);
    if (
      lookups.data &&
      modelSeq !== 0 &&
      !lookups.data.models.some((m) => m.seq === modelSeq)
    ) {
      setModelSeq(0);
    }
    if (
      lookups.data &&
      specSeq !== 0 &&
      !lookups.data.specs.some((s) => s.seq === specSeq)
    ) {
      setSpecSeq(0);
    }
  }

  const writeStatus = useQuery({
    queryKey: ["procFlowManageWriteStatus", apiBase],
    queryFn: () => fetchWriteStatus(apiBase),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const writeEnabled = writeStatus.data === true;

  const plans = useQuery({
    queryKey: ["procFlowManagePlans", committed.factUnit, apiBase],
    queryFn: () => fetchPlans({ factUnit: committed.factUnit }, apiBase),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const status = useQuery({
    queryKey: ["procFlowManageStatus", committed, apiBase],
    queryFn: () => fetchProcTypeStatus(committed, apiBase),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const statusData = status.data ?? { columns: [], rows: [], cells: [] };

  const entries = useQuery({
    queryKey: ["procFlowManageEntries", committed.factUnit, selectedPlanNo, apiBase],
    queryFn: () =>
      fetchEntries(
        { factUnit: committed.factUnit, prodPlanNo: selectedPlanNo ?? "" },
        apiBase,
      ),
    enabled: selectedPlanNo !== null,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const entryRows = entries.data ?? [];

  /* ---------- 동작 ---------- */
  const runQuery = () => {
    setCommitted({ factUnit, specSeq, modelSeq, serialNo: serialInput.trim() });
    setSelectedPlanNo(null);
    setPatches(new Map());
    setSelectedKeys(new Set());
  };

  const selectPlan = (row: PlanRow) => {
    setSelectedPlanNo(row.ProdPlanNo);
    setPatches(new Map());
    setSelectedKeys(new Set());
  };

  const onPatch = (key: string, patch: EntryPatch) => {
    setPatches((prev) => {
      const next = new Map(prev);
      next.set(key, { ...next.get(key), ...patch });
      return next;
    });
  };

  const refreshAfterWrite = () => {
    // SS2 재조회 + SS1 완료율 + SS3 완료셀 동시 갱신 (스펙 §1.4: ChkInfo가 공통 원천)
    void queryClient.invalidateQueries({ queryKey: ["procFlowManageEntries"] });
    void queryClient.invalidateQueries({ queryKey: ["procFlowManagePlans"] });
    void queryClient.invalidateQueries({ queryKey: ["procFlowManageStatus"] });
    setPatches(new Map());
    setSelectedKeys(new Set());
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
      setDialog({
        title,
        message: err instanceof Error ? err.message : "요청 실패",
      });
    } finally {
      setBusy(false);
    }
  };

  const saveDirty = () => {
    const dirtyRows = entryRows.filter((r) => patches.has(entryKey(r)));
    if (!dirtyRows.length) {
      setDialog({ title: "실적저장", message: "변경된 행이 없습니다." });
      return;
    }
    void runWrite(
      "실적저장",
      () =>
        postChkSave(
          dirtyRows.map((r) => entryToPayload(r, patches.get(entryKey(r)))),
          apiBase,
        ),
      `저장되었습니다. (${dirtyRows.length}건)`,
    );
  };

  const toggleComplete = (row: (typeof entryRows)[number]) => {
    // 원행 payload 그대로 — CompleteDate 원값 재전송 (스펙 §1.6 함정②)
    void runWrite("완료/해제", () => postChkToggle(entryToPayload(row), apiBase));
  };

  const deleteSelected = () => {
    const rows = entryRows.filter((r) => selectedKeys.has(entryKey(r)));
    if (!rows.length) {
      setDialog({ title: "실적삭제", message: "삭제할 행을 선택하여 주시기 바랍니다." });
      return;
    }
    setConfirmDelete(true);
  };

  const confirmDeleteRun = () => {
    setConfirmDelete(false);
    const rows = entryRows.filter((r) => selectedKeys.has(entryKey(r)));
    void runWrite(
      "실적삭제",
      () => postChkDelete(rows.map((r) => entryToPayload(r)), apiBase),
      `삭제되었습니다. (${rows.length}건)`,
    );
  };

  /* ---------- 렌더 ---------- */
  const models = lookups.data?.models ?? [];
  const specs = lookups.data?.specs ?? [];
  const selEntry = entryRows[0];
  const entryHeader = selectedPlanNo
    ? `${selectedPlanNo}${selEntry ? ` · ${(selEntry.ModelName ?? "").trim()} ${(selEntry.SerialNo ?? "").trim()}` : ""}`
    : "생산계획 선택";
  return (
    <div className="flex h-screen flex-col gap-2.5 bg-[#F5F7FA] p-2.5">
      <header className="flex shrink-0 items-center gap-3 rounded-xl border border-[#e9edf3] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(20,40,80,0.05)]">
        <span className="h-5 w-1 rounded bg-gradient-to-b from-[#3b82f6] to-[#2456c7]" />
        <h1 className="text-[15px] font-extrabold text-[#1b2942]">POP 공정흐름진행관리</h1>
        {!writeEnabled ? (
          <span className="rounded-md border border-[#f0d98a] bg-[#fff7d6] px-2 py-0.5 text-[11px] font-bold text-[#7a6000]">
            쓰기 비활성 (POP_WORKENTRY_WRITE_ENABLED)
          </span>
        ) : null}
      </header>

      <FilterBar
        factUnits={factUnits.data ?? []}
        factUnit={factUnit}
        onFactUnit={setFactUnit}
        specs={specs}
        specSeq={specSeq}
        onSpec={setSpecSeq}
        models={models}
        modelSeq={modelSeq}
        onModel={setModelSeq}
        serialInput={serialInput}
        onSerialInput={setSerialInput}
        onQuery={runQuery}
        onSave={saveDirty}
        onDelete={deleteSelected}
        writeEnabled={writeEnabled}
        busy={busy}
        lookupsError={lookups.isError}
        fetching={status.isFetching || plans.isFetching}
      />

      <div className="flex min-h-0 flex-1 gap-2.5">
        {/* 좌: 생산계획 + 실적입력 */}
        <div className="flex w-[560px] shrink-0 flex-col gap-2.5">
          <section className={`${CARD_CLS} flex min-h-0 flex-[2] flex-col`}>
            <div className={CARD_HD_CLS}>
              <h2 className={CARD_TITLE_CLS}>생산계획</h2>
              <span className={CARD_CNT_CLS}>{(plans.data ?? []).length}</span>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              <PlanGrid
                rows={plans.data ?? []}
                selectedProdPlanNo={selectedPlanNo}
                onSelect={selectPlan}
                isLoading={plans.isLoading}
              />
              {plans.isError ? (
                <p className="p-2 text-[12px] text-[#c22]">생산계획 조회 실패</p>
              ) : null}
            </div>
          </section>
          <section className={`${CARD_CLS} flex min-h-0 flex-[3] flex-col`}>
            <div className={CARD_HD_CLS}>
              <h2 className={CARD_TITLE_CLS}>실적입력</h2>
              <span className={CARD_SUB_CLS}>{entryHeader}</span>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              <EntryGrid
                rows={entryRows}
                patches={patches}
                onPatch={onPatch}
                selectedKeys={selectedKeys}
                onToggleSelect={(key) =>
                  setSelectedKeys((prev) => {
                    const next = new Set(prev);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
                onToggleComplete={toggleComplete}
                writeEnabled={writeEnabled}
                busy={busy}
                isLoading={entries.isLoading}
              />
              {entries.isError ? (
                <p className="p-2 text-[12px] text-[#c22]">실적입력 조회 실패</p>
              ) : null}
            </div>
          </section>
        </div>

        {/* 우: 진행현황 (재설계 크로스탭) */}
        <section className={`${CARD_CLS} flex min-h-0 flex-1 flex-col`}>
          <div className={CARD_HD_CLS}>
            <h2 className={CARD_TITLE_CLS}>진행현황</h2>
            <span className={CARD_SUB_CLS}>
              호기 {statusData.rows.length} · 공정흐름 {statusData.columns.length}단계
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <ProgressCrossTab
              data={statusData}
              isLoading={status.isLoading}
              isError={status.isError}
            />
          </div>
        </section>
      </div>

      {/* 결과/오류 다이얼로그 */}
      {dialog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div className="w-[360px] overflow-hidden rounded-xl border border-[#e2e8f1] bg-white shadow-2xl">
            <div className="bg-[#2456c7] px-4 py-2.5 text-[13px] font-extrabold text-white">
              {dialog.title}
            </div>
            <p className="whitespace-pre-line px-4 py-4 text-[13px] text-[#33415c]">
              {dialog.message}
            </p>
            <div className="flex justify-end border-t border-[#eef1f5] px-4 py-2.5">
              <button type="button" onClick={() => setDialog(null)} className={BTN_SEC}>
                확인
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 삭제 확인 */}
      {confirmDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div className="w-[360px] overflow-hidden rounded-xl border border-[#e2e8f1] bg-white shadow-2xl">
            <div className="bg-[#2456c7] px-4 py-2.5 text-[13px] font-extrabold text-white">실적삭제</div>
            <p className="px-4 py-4 text-[13px] text-[#33415c]">
              선택한 {selectedKeys.size}건의 완료확인 실적을 삭제하시겠습니까?
            </p>
            <div className="flex justify-end gap-2 border-t border-[#eef1f5] px-4 py-2.5">
              <button type="button" onClick={() => setConfirmDelete(false)} className={BTN_SEC}>
                취소
              </button>
              <button type="button" onClick={confirmDeleteRun} className={BTN_SEC}>
                삭제
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

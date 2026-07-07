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
import { ProcFlowCrossTab } from "../_shared/ProcFlowCrossTab";
import { SearchSelect } from "../_shared/SearchSelect";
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

const DEFAULT_FACT_UNIT_CPT = 2; // 원화면 기본 생산사업장 CPT (스펙 §0)

const LABEL_CLS = "shrink-0 text-[13px] font-bold text-[#333c48]";
const BTN_CLS =
  "h-[26px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 text-[12px] font-bold hover:to-[#cfd6de] disabled:opacity-50";
const PANEL_CLS = "border border-[#b6bcc4] bg-white";
const PANEL_TITLE_CLS =
  "border-b border-[#b6bcc4] bg-[#f0f4f8] px-2 py-1 text-[12px] font-bold text-[#333c48]";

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
  return (
    <div className="flex h-screen flex-col gap-2 bg-[#f5f5f7] p-2">
      <header className="flex shrink-0 items-center gap-3 border border-[#8d949e] bg-[#2e4a6b] px-3 py-1.5">
        <h1 className="text-[15px] font-bold text-white">POP 공정흐름진행관리</h1>
        {!writeEnabled ? (
          <span className="border border-[#e0b400] bg-[#fff7d6] px-2 py-0.5 text-[11px] font-bold text-[#7a6000]">
            쓰기 비활성 (POP_WORKENTRY_WRITE_ENABLED)
          </span>
        ) : null}
      </header>

      {/* 조회조건 — 원화면: 생산사업장/사양구조/기종/호기 + 조회/실적저장/실적삭제 */}
      <section className="flex shrink-0 flex-wrap items-center gap-2 border border-[#b6bcc4] bg-white px-2 py-1.5">
        <span className={`${LABEL_CLS} text-[#c22]`}>생산사업장</span>
        <select
          value={factUnit}
          onChange={(e) => setFactUnit(Number(e.target.value))}
          className="h-[26px] w-[110px] border border-[#9aa3ae] bg-[#eaf3fb] px-1 text-[13px] outline-none"
        >
          {(factUnits.data ?? []).map((f) => (
            <option key={f.FactUnit} value={f.FactUnit}>
              {f.FactUnitName}
            </option>
          ))}
        </select>

        <span className={LABEL_CLS}>사양구조</span>
        <SearchSelect
          items={lookups.data?.specs ?? []}
          value={specSeq}
          onChange={setSpecSeq}
          placeholder="(전체)"
          disabled={lookups.isError}
        />

        <span className={LABEL_CLS}>기종</span>
        <SearchSelect
          items={lookups.data?.models ?? []}
          value={modelSeq}
          onChange={setModelSeq}
          placeholder="(전체)"
          disabled={lookups.isError}
        />

        <span className={LABEL_CLS}>호기</span>
        <input
          value={serialInput}
          onChange={(e) => setSerialInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && runQuery()}
          className="h-[26px] w-[90px] border border-[#9aa3ae] bg-white px-1.5 text-[13px] outline-none"
        />

        <button type="button" onClick={runQuery} className={BTN_CLS}>
          조회
        </button>
        <button
          type="button"
          onClick={saveDirty}
          disabled={!writeEnabled || busy}
          className={BTN_CLS}
        >
          실적저장
        </button>
        <button
          type="button"
          onClick={deleteSelected}
          disabled={!writeEnabled || busy}
          className={BTN_CLS}
        >
          실적삭제
        </button>

        <span className="text-[12px] text-[#8a93a0]">
          ※ 진행현황은 최근 1년 실적 기준
          {status.isFetching || plans.isFetching ? " — 조회 중…" : ""}
        </span>
      </section>

      <div className="flex min-h-0 flex-1 gap-2">
        {/* 좌: 생산계획 + 실적입력 */}
        <div className="flex w-[520px] shrink-0 flex-col gap-2">
          <section className={`${PANEL_CLS} flex min-h-0 flex-[2] flex-col`}>
            <h2 className={PANEL_TITLE_CLS}>생산계획</h2>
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
          <section className={`${PANEL_CLS} flex min-h-0 flex-[3] flex-col`}>
            <h2 className={PANEL_TITLE_CLS}>
              실적입력{selectedPlanNo ? ` — ${selectedPlanNo}` : ""}
            </h2>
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

        {/* 우: 진행현황 크로스탭 (공용 컴포넌트 — 2003812와 동일 SP/규칙) */}
        <section className={`${PANEL_CLS} flex min-h-0 flex-1 flex-col`}>
          <h2 className={PANEL_TITLE_CLS}>진행현황</h2>
          <div className="min-h-0 flex-1 overflow-auto">
            <ProcFlowCrossTab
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
          <div className="w-[360px] border border-[#8d949e] bg-white shadow-xl">
            <div className="border-b border-[#b6bcc4] bg-[#2e4a6b] px-3 py-1.5 text-[13px] font-bold text-white">
              {dialog.title}
            </div>
            <p className="whitespace-pre-line px-3 py-4 text-[13px]">{dialog.message}</p>
            <div className="flex justify-end border-t border-[#e2e6ea] px-3 py-2">
              <button type="button" onClick={() => setDialog(null)} className={BTN_CLS}>
                확인
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 삭제 확인 */}
      {confirmDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div className="w-[360px] border border-[#8d949e] bg-white shadow-xl">
            <div className="border-b border-[#b6bcc4] bg-[#2e4a6b] px-3 py-1.5 text-[13px] font-bold text-white">
              실적삭제
            </div>
            <p className="px-3 py-4 text-[13px]">
              선택한 {selectedKeys.size}건의 완료확인 실적을 삭제하시겠습니까?
            </p>
            <div className="flex justify-end gap-2 border-t border-[#e2e6ea] px-3 py-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className={BTN_CLS}
              >
                취소
              </button>
              <button type="button" onClick={confirmDeleteRun} className={BTN_CLS}>
                삭제
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

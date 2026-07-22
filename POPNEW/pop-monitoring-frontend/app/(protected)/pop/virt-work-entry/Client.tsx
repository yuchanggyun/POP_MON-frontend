// app/(protected)/pop/virt-work-entry/Client.tsx
// POP 가상 작업지시 실적등록 + 생산계획 매핑 (신규 웹 전용 화면).
// 스펙: docs/superpowers/specs/2026-07-21-pop-virt-work-entry-design.md §3.1
// 상태관리·캐스케이드 조회 패턴은 ../work-entry/Client.tsx를 참고해 이 화면 전용으로 새로 작성.
// 5초 자동갱신 미적용(가상 화면은 단독 사용 — YAGNI, 브리프 §Step2).

"use client";

import { useEffect, useState } from "react";
import { GroupBox } from "../work-entry/_components/GroupBox";
import { MessageDialog, type DialogState } from "../work-entry/_components/MessageDialog";
import { virtApi, fetchFactUnits, fetchWorkerPairs } from "./_lib/api";
import type { VirtOrderRow, VirtProcRow, VirtWorkerRow, FactUnitRow, WorkerPairRow } from "./_lib/types";
import { VirtOrderGrid, VirtProcGrid, VirtWorkerGrid, WorkerStartDialog } from "./_components/EntryGrids";
import { IssueDialog } from "./_components/IssueDialog";

const DEFAULT_FACT_UNIT = 4; // ATT 우선 (설계 스펙 §0 결정1)

const BTN_CLS =
  "h-[44px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 text-[14px] font-bold text-[#1b2430] shadow-sm hover:from-[#f2f6fb] hover:to-[#cfd6de] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";
const TAB_CLS =
  "border border-b-0 border-[#8d949e] px-4 py-1.5 text-[13px] font-bold";

type Tab = "entry" | "mapping";

export default function VirtWorkEntryClient({ userSeq }: { userSeq: number }) {
  const [tab, setTab] = useState<Tab>("entry");
  const [factUnit, setFactUnit] = useState<number>(DEFAULT_FACT_UNIT);
  const [factUnits, setFactUnits] = useState<FactUnitRow[]>([]);

  const [orders, setOrders] = useState<VirtOrderRow[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<VirtOrderRow | null>(null);

  const [procs, setProcs] = useState<VirtProcRow[]>([]);
  const [procsLoading, setProcsLoading] = useState(false);
  const [procsError, setProcsError] = useState(false);
  const [selectedProc, setSelectedProc] = useState<VirtProcRow | null>(null);
  const [actualQtyOverride, setActualQtyOverride] = useState<Record<number, string>>({});

  const [workers, setWorkers] = useState<VirtWorkerRow[]>([]);
  const [workersLoading, setWorkersLoading] = useState(false);
  const [workersError, setWorkersError] = useState(false);

  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [busy, setBusy] = useState(false);
  const [startDialogOpen, setStartDialogOpen] = useState(false);
  const [workerPairs, setWorkerPairs] = useState<WorkerPairRow[]>([]);
  const [issueDialogOpen, setIssueDialogOpen] = useState(false);

  const showMessage = (message: string, title?: string) => setDialog({ title, message });
  const confirmDialog = (message: string, onYes: () => void) =>
    setDialog({ message, confirm: true, onYes });

  // 사업부 콤보 (최초 1회)
  useEffect(() => {
    let cancelled = false;
    fetchFactUnits()
      .then((rows) => {
        if (!cancelled) setFactUnits(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // 가상지시 목록 — 사업부 변경 시 재조회 (Status 미지정 = 백엔드 기본 OPEN)
  const reloadOrders = () => {
    setOrdersLoading(true);
    setOrdersError(false);
    return virtApi
      .orders({ factUnit })
      .then((rows) => {
        setOrders(rows ?? []);
        return rows ?? [];
      })
      .catch(() => {
        setOrdersError(true);
        return [] as VirtOrderRow[];
      })
      .finally(() => setOrdersLoading(false));
  };

  useEffect(() => {
    setSelectedOrder(null);
    setSelectedProc(null);
    setWorkers([]);
    setActualQtyOverride({});
    void reloadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [factUnit]);

  // 공정 목록 — 가상지시 선택 시 재조회
  const reloadProcs = (virtOrderSeq: number) => {
    setProcsLoading(true);
    setProcsError(false);
    return virtApi
      .procs(virtOrderSeq)
      .then((rows) => {
        setProcs(rows ?? []);
        return rows ?? [];
      })
      .catch(() => {
        setProcsError(true);
        return [] as VirtProcRow[];
      })
      .finally(() => setProcsLoading(false));
  };

  useEffect(() => {
    if (!selectedOrder) {
      setProcs([]);
      return;
    }
    void reloadProcs(selectedOrder.VirtOrderSeq);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOrder?.VirtOrderSeq]);

  // 투입 작업자 — 공정 선택 시 재조회 (VirtWorkSeq 없으면 미시작 → 빈 목록)
  const reloadWorkers = (virtWorkSeq: number) => {
    setWorkersLoading(true);
    setWorkersError(false);
    return virtApi
      .workers(virtWorkSeq)
      .then((rows) => setWorkers(rows ?? []))
      .catch(() => setWorkersError(true))
      .finally(() => setWorkersLoading(false));
  };

  useEffect(() => {
    if (!selectedProc || selectedProc.VirtWorkSeq == null) {
      setWorkers([]);
      return;
    }
    void reloadWorkers(selectedProc.VirtWorkSeq);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProc?.VirtWorkSeq]);

  const onChangeFactUnit = (next: number) => setFactUnit(next);

  const onSelectOrder = (row: VirtOrderRow) => {
    setSelectedOrder(row);
    setSelectedProc(null);
    setWorkers([]);
    setActualQtyOverride({});
  };

  const onSelectProc = (row: VirtProcRow) => setSelectedProc(row);

  const onActualQtyChange = (row: VirtProcRow, value: string) =>
    setActualQtyOverride((prev) => ({ ...prev, [row.VirtProcSerl]: value }));

  const currentActualQty = (row: VirtProcRow): number | undefined => {
    const v = actualQtyOverride[row.VirtProcSerl];
    if (v == null) return row.ActualQty ?? undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };

  /** 공통 쓰기 완료 후처리 — 공정/지시 목록 재조회 + 선택 유지(같은 VirtProcSerl 재탐색) */
  const afterWrite = async () => {
    const orderSeq = selectedOrder?.VirtOrderSeq;
    const keepSerl = selectedProc?.VirtProcSerl;
    void reloadOrders();
    if (orderSeq == null) return;
    const nextProcs = await reloadProcs(orderSeq);
    const next = keepSerl != null ? (nextProcs.find((p) => p.VirtProcSerl === keepSerl) ?? null) : null;
    setSelectedProc(next);
    // 투입 작업자 명시적 재조회 — end/stop은 VirtWorkSeq가 그대로라 selectedProc?.VirtWorkSeq
    // effect deps가 안 바뀌어 자동 재조회가 스킵된다(T7 리뷰 MEDIUM). 여기서 직접 재조회한다.
    if (next?.VirtWorkSeq != null) {
      void reloadWorkers(next.VirtWorkSeq);
    } else {
      setWorkers([]);
    }
  };

  const runWrite = async (title: string, exec: () => Promise<unknown>, successMessage: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await exec();
      setDialog({ title, message: successMessage });
      await afterWrite();
    } catch (err) {
      setDialog({ title, message: err instanceof Error ? err.message : "요청 실패" });
    } finally {
      setBusy(false);
    }
  };

  // 시작: 다이얼로그로 작업자 선택 후 확정
  const onStartClick = () => {
    if (!selectedOrder || !selectedProc) {
      showMessage("공정을 선택하여 주시기 바랍니다.");
      return;
    }
    if (selectedProc.WorkStatus === 2000278001) {
      showMessage("이미 작업중인 공정입니다.");
      return;
    }
    setStartDialogOpen(true);
    void fetchWorkerPairs(factUnit)
      .then((rows) => setWorkerPairs(rows ?? []))
      .catch(() => setWorkerPairs([]));
  };

  const confirmStart = (empSeqs: number[]) => {
    if (!selectedOrder || !selectedProc) return;
    if (empSeqs.length === 0) {
      showMessage("작업자를 선택하여 주시기 바랍니다.");
      return;
    }
    setStartDialogOpen(false);
    void runWrite(
      "시작",
      () =>
        virtApi.workSave({
          action: "start",
          virtOrderSeq: selectedOrder.VirtOrderSeq,
          procTypeSeq: selectedProc.ProcTypeSeq,
          procSeq: selectedProc.ProcSeq,
          empSeqs,
          userSeq,
        }),
      "작업이 시작되었습니다.",
    );
  };

  const onEnd = () => {
    if (!selectedOrder || !selectedProc || selectedProc.VirtWorkSeq == null || selectedProc.WorkStatus !== 2000278001) {
      showMessage("시작되지 않은 작업은 종료 할 수 없습니다");
      return;
    }
    void runWrite(
      "종료",
      () =>
        virtApi.workSave({
          action: "end",
          virtOrderSeq: selectedOrder.VirtOrderSeq,
          virtWorkSeq: selectedProc.VirtWorkSeq,
          actualQty: currentActualQty(selectedProc),
          userSeq,
        }),
      "작업이 종료되었습니다.",
    );
  };

  const onStop = () => {
    if (!selectedOrder || !selectedProc || selectedProc.VirtWorkSeq == null || selectedProc.WorkStatus !== 2000278001) {
      showMessage("시작되지 않은 작업은 중단 할 수 없습니다");
      return;
    }
    void runWrite(
      "중단",
      () =>
        virtApi.workSave({
          action: "stop",
          virtOrderSeq: selectedOrder.VirtOrderSeq,
          virtWorkSeq: selectedProc.VirtWorkSeq,
          userSeq,
        }),
      "작업이 중단되었습니다.",
    );
  };

  const onDelete = () => {
    if (!selectedOrder || !selectedProc || selectedProc.VirtWorkSeq == null) {
      showMessage("삭제할 실적이 없습니다. 공정을 선택하여 주시기 바랍니다.");
      return;
    }
    const virtWorkSeq = selectedProc.VirtWorkSeq;
    const virtOrderSeq = selectedOrder.VirtOrderSeq;
    confirmDialog("선택한 공정의 실적을 삭제하시겠습니까?", () => {
      void runWrite(
        "실적삭제",
        () => virtApi.workSave({ action: "delete", virtOrderSeq, virtWorkSeq, userSeq }),
        "실적이 삭제되었습니다.",
      );
    });
  };

  const onIssued = (virtOrderNo: string) => {
    setIssueDialogOpen(false);
    showMessage(`가상지시가 발행되었습니다.\n지시번호: ${virtOrderNo}`, "가상지시 발행");
    void reloadOrders();
  };

  return (
    <div
      className="flex h-screen flex-col gap-1.5 overflow-hidden bg-[#e6e9ee] p-1.5"
      style={{ fontFamily: "'돋움', Dotum, '굴림', Gulim, 'Malgun Gothic', sans-serif" }}
    >
      <div className="flex shrink-0 items-center gap-3 border border-[#b6bcc4] bg-[#2e4a6b] px-3 py-1.5">
        <h1 className="text-[15px] font-bold text-white">가상 작업지시 실적등록</h1>
        <span className="ml-auto text-[11px] text-[#c8d6e8]">{busy ? "저장 중…" : ""}</span>
      </div>

      {/* 탭 */}
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={() => setTab("entry")}
          className={`${TAB_CLS} ${tab === "entry" ? "bg-white text-[#12325e]" : "bg-[#dde3ea] text-[#5b6470]"}`}
        >
          실적등록
        </button>
        <button
          type="button"
          onClick={() => setTab("mapping")}
          className={`${TAB_CLS} ${tab === "mapping" ? "bg-white text-[#12325e]" : "bg-[#dde3ea] text-[#5b6470]"}`}
        >
          생산계획 매핑
        </button>
      </div>

      {tab === "mapping" ? (
        <div className="flex min-h-0 flex-1 items-center justify-center border border-[#b6bcc4] bg-white text-[13px] text-[#8a93a0]">
          생산계획 매핑 탭은 Task 9에서 구현됩니다.
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5">
          {/* 툴바 */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 border border-[#b6bcc4] bg-white px-2 py-1.5">
            <span className="text-[13px] font-bold text-[#333c48]">사업부</span>
            <select
              className="h-[30px] border border-[#9aa3ae] bg-white px-1.5 text-[13px] outline-none"
              value={factUnit}
              onChange={(e) => onChangeFactUnit(Number(e.target.value))}
            >
              {(factUnits.length ? factUnits : [{ FactUnit: DEFAULT_FACT_UNIT, FactUnitName: "ATT" }]).map((f) => (
                <option key={f.FactUnit} value={f.FactUnit}>
                  {f.FactUnitName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setIssueDialogOpen(true)}
              className={`${BTN_CLS} w-[140px]`}
            >
              가상지시 발행
            </button>
            <div className="ml-auto flex gap-2">
              <button type="button" onClick={onStartClick} className={`${BTN_CLS} w-[92px]`}>
                시작
              </button>
              <button type="button" onClick={onEnd} className={`${BTN_CLS} w-[92px]`}>
                종료
              </button>
              <button type="button" onClick={onStop} className={`${BTN_CLS} w-[92px]`}>
                중단
              </button>
              <button type="button" onClick={onDelete} className={`${BTN_CLS} w-[92px]`}>
                삭제
              </button>
            </div>
          </div>

          {/* 3패널 */}
          <div className="flex min-h-0 flex-1 gap-1.5">
            <GroupBox title="가상지시 목록" className="w-[420px] shrink-0">
              {ordersError ? (
                <p className="p-3 text-[12px] text-[#c22]">가상지시 로딩 실패</p>
              ) : (
                <VirtOrderGrid
                  rows={orders}
                  selectedSeq={selectedOrder?.VirtOrderSeq ?? null}
                  onSelect={onSelectOrder}
                  loading={ordersLoading}
                />
              )}
            </GroupBox>

            <GroupBox title="공정 목록" className="min-h-0 min-w-0 flex-1">
              {procsError ? (
                <p className="p-3 text-[12px] text-[#c22]">공정 로딩 실패</p>
              ) : (
                <VirtProcGrid
                  rows={procs}
                  selectedSerl={selectedProc?.VirtProcSerl ?? null}
                  onSelect={onSelectProc}
                  actualQtyOverride={actualQtyOverride}
                  onActualQtyChange={onActualQtyChange}
                  loading={procsLoading}
                />
              )}
            </GroupBox>

            <GroupBox title="투입 작업자" className="w-[360px] shrink-0">
              {workersError ? (
                <p className="p-3 text-[12px] text-[#c22]">투입 작업자 로딩 실패</p>
              ) : (
                <VirtWorkerGrid rows={workers} loading={workersLoading} />
              )}
            </GroupBox>
          </div>
        </div>
      )}

      {startDialogOpen ? (
        <WorkerStartDialog
          pairs={workerPairs}
          busy={busy}
          onConfirm={confirmStart}
          onCancel={() => setStartDialogOpen(false)}
        />
      ) : null}
      <IssueDialog
        open={issueDialogOpen}
        factUnit={factUnit}
        userSeq={userSeq}
        onClose={() => setIssueDialogOpen(false)}
        onIssued={onIssued}
      />
      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}

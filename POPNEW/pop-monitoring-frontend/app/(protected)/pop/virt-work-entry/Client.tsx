// app/(protected)/pop/virt-work-entry/Client.tsx
// POP 가상 작업지시 실적등록 + 생산계획 매핑 (신규 웹 전용 화면).
// 스펙: docs/superpowers/specs/2026-07-21-pop-virt-work-entry-design.md §3.1
// 상태관리·캐스케이드 조회 패턴은 ../work-entry/Client.tsx를 참고해 이 화면 전용으로 새로 작성.
// 5초 자동갱신 미적용(가상 화면은 단독 사용 — YAGNI, 브리프 §Step2).

"use client";

import { useEffect, useMemo, useState } from "react";
import { GroupBox } from "../work-entry/_components/GroupBox";
import { MessageDialog, type DialogState } from "../work-entry/_components/MessageDialog";
import { virtApi, fetchFactUnits, fetchWorkerPairs } from "./_lib/api";
import type { VirtOrderRow, VirtProcRow, VirtWorkerRow, FactUnitRow, WorkerPairRow } from "./_lib/types";
import { VirtOrderGrid, VirtProcGrid, VirtWorkerGrid, WorkerStartDialog } from "./_components/EntryGrids";
import {
  BTN_BASE,
  BTN_HOVER,
  CTL,
  HINT,
  PAGE,
  PAGE_TITLE_BAR,
  TAB_BASE,
  TAB_OFF,
  TAB_ON,
  TEXT_ERROR,
  TOOLBAR,
  TOOLBAR_LABEL,
  TYPE,
} from "../work-entry/_line/lineTheme";
import { IssueDialog } from "./_components/IssueDialog";
import { MappingTab } from "./_components/MappingTab";

const DEFAULT_FACT_UNIT = 4; // ATT 우선 (설계 스펙 §0 결정1)

// 그라디언트 3색 -> 플랫(목업 컨트롤 계약). 14px 는 7단계 척도 밖이라 T4(15px)로 올린다(KSDS §7 G2).
const BTN_CLS = `${BTN_BASE} ${BTN_HOVER} h-11 px-4 ${TYPE.T4} disabled:cursor-not-allowed`;

type Tab = "entry" | "mapping";

export default function VirtWorkEntryClient({ userSeq }: { userSeq: number }) {
  const [tab, setTab] = useState<Tab>("entry");
  const [factUnit, setFactUnit] = useState<number>(DEFAULT_FACT_UNIT);
  const [factUnits, setFactUnits] = useState<FactUnitRow[]>([]);

  const [orders, setOrders] = useState<VirtOrderRow[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<VirtOrderRow | null>(null);
  /** 조회 조건 — 이미 받아 온 목록을 좁힌다(서버 왕복 없음) */
  const [modelQ, setModelQ] = useState("");
  const [serialQ, setSerialQ] = useState("");

  const [procs, setProcs] = useState<VirtProcRow[]>([]);
  const [procsLoading, setProcsLoading] = useState(false);
  const [procsError, setProcsError] = useState(false);
  const [selectedProc, setSelectedProc] = useState<VirtProcRow | null>(null);
  const [actualQtyOverride, setActualQtyOverride] = useState<Record<number, string>>({});

  const [workers, setWorkers] = useState<VirtWorkerRow[]>([]);
  const [workersLoading, setWorkersLoading] = useState(false);
  const [workersError, setWorkersError] = useState(false);

  /** 조회 조건에 쓸 기종 목록 — 받은 데이터에서 뽑는다(마스터를 따로 부르지 않는다) */
  const modelOptions = useMemo(
    () => [...new Set(orders.map((o) => o.ModelName).filter(Boolean))].sort() as string[],
    [orders],
  );

  /**
   * 조회 조건으로 좁힌 목록 — 기종은 정확히, **호기는 부분일치**다.
   * 현장은 「1042」 를 기억하지 `CP42RZ_붐제관 1042` 를 외우지 않는다.
   *
   * ★ 걸러도 **선택은 지우지 않는다** — 작업 중에 조건을 바꿨다고 고르던 지시를 잃으면
   *   가운데·오른쪽 표가 통째로 비어 그게 더 나쁘다.
   */
  const shownOrders = useMemo(() => {
    const sq = serialQ.trim();
    if (!modelQ && !sq) return orders;
    return orders.filter(
      (o) =>
        (!modelQ || o.ModelName === modelQ) &&
        (!sq || String(o.SerialNo ?? "").includes(sq)),
    );
  }, [orders, modelQ, serialQ]);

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

  const onChangeFactUnit = (next: number) => {
    setFactUnit(next);
    // 사업부가 바뀌면 목록 자체가 갈린다 — 조건을 남겨 두면 빈 표가 뜨고
    // 그 원인이 화면에 보이지 않는다.
    setModelQ("");
    setSerialQ("");
  };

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
      className={`${PAGE} flex h-screen flex-col gap-2 overflow-hidden p-2`}
    >
      <div className={PAGE_TITLE_BAR}>
        <h1 className={`${TYPE.T5} m-0 whitespace-nowrap`}>가상 작업지시 실적등록</h1>
        <span className={`${HINT} ml-auto`}>{busy ? "저장 중…" : ""}</span>
      </div>

      {/* 탭 */}
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={() => setTab("entry")}
          className={`${TAB_BASE} ${tab === "entry" ? TAB_ON : TAB_OFF}`}
        >
          실적등록
        </button>
        <button
          type="button"
          onClick={() => setTab("mapping")}
          className={`${TAB_BASE} ${tab === "mapping" ? TAB_ON : TAB_OFF}`}
        >
          생산계획 매핑
        </button>
      </div>

      {tab === "mapping" ? (
        <MappingTab factUnit={factUnit} userSeq={userSeq} />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5">
          {/* 툴바 */}
          <div className={TOOLBAR}>
            <span className={TOOLBAR_LABEL}>사업부</span>
            <select
              className={CTL}
              value={factUnit}
              onChange={(e) => onChangeFactUnit(Number(e.target.value))}
            >
              {(factUnits.length ? factUnits : [{ FactUnit: DEFAULT_FACT_UNIT, FactUnitName: "ATT" }]).map((f) => (
                <option key={f.FactUnit} value={f.FactUnit}>
                  {f.FactUnitName}
                </option>
              ))}
            </select>
            <span className={TOOLBAR_LABEL}>기종</span>
            <select
              className={`${CTL} w-[200px]`}
              value={modelQ}
              onChange={(e) => setModelQ(e.target.value)}
            >
              <option value="">전체</option>
              {modelOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <span className={TOOLBAR_LABEL}>호기</span>
            <input
              className={`${CTL} w-[130px]`}
              value={serialQ}
              onChange={(e) => setSerialQ(e.target.value)}
              placeholder="부분일치 (예: 1042)"
            />
            <button
              type="button"
              onClick={() => {
                setModelQ("");
                setSerialQ("");
              }}
              disabled={!modelQ && !serialQ.trim()}
              className={`${BTN_CLS} w-[76px]`}
            >
              초기화
            </button>
            <span className={TOOLBAR_LABEL}>
              {modelQ || serialQ.trim()
                ? `${shownOrders.length} / ${orders.length}건`
                : `${orders.length}건`}
            </span>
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
                <p className={`p-3 ${TEXT_ERROR}`}>가상지시 로딩 실패</p>
              ) : (
                <VirtOrderGrid
                  rows={shownOrders}
                  selectedSeq={selectedOrder?.VirtOrderSeq ?? null}
                  onSelect={onSelectOrder}
                  loading={ordersLoading}
                />
              )}
            </GroupBox>

            <GroupBox title="공정 목록" className="min-h-0 min-w-0 flex-1">
              {procsError ? (
                <p className={`p-3 ${TEXT_ERROR}`}>공정 로딩 실패</p>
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
                <p className={`p-3 ${TEXT_ERROR}`}>투입 작업자 로딩 실패</p>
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

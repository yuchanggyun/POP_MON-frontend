// app/(protected)/pop/virt-work-entry/_components/MappingTab.tsx
// 생산계획 매핑 탭: ①좌측 OPEN 가상지시 선택 → ②우측 필터(기간/계획번호)로
// 실계획 후보 조회 → ③FullMatch=1 후보만 선택 가능(0은 MissingProcs 사유 표기) →
// ④매핑 실행(확인 다이얼로그) → virtApi.map → transferred 건수 표시 + 양쪽 재조회.
// 좌측 목록 그리드는 ./EntryGrids.tsx의 VirtOrderGrid를 그대로 재사용.
// 모달/그룹박스 관례는 ../../work-entry/_components(GroupBox·MessageDialog)를 참고해
// 재사용(그 폴더 파일 자체는 읽기만 하고 수정하지 않음).
// 스펙: docs/superpowers/specs/2026-07-21-pop-virt-work-entry-design.md §3.1 (매핑 탭)

"use client";

import { useEffect, useRef, useState } from "react";
import { GroupBox } from "../../work-entry/_components/GroupBox";
import { MessageDialog, type DialogState } from "../../work-entry/_components/MessageDialog";
import { virtApi } from "../_lib/api";
import type { VirtOrderRow, MapCandidateRow } from "../_lib/types";
import { VirtOrderGrid, formatYmd, formatQty } from "./EntryGrids";
import {
  BADGE_NEUTRAL,
  BADGE_SUCCESS,
  BTN_BASE,
  BTN_HOVER,
  CTL,
  INPUT_DISABLED,
  TD_BASE as TD_TOKEN,
  TD_ROWNUM,
  TEXT_AMBER,
  TEXT_EMPTY,
  TEXT_ERROR,
  TEXT_INFO,
  TEXT_SUB,
  TH,
  TOOLBAR,
  TOOLBAR_LABEL,
  TYPE,
  zonePlanRowStyle,
} from "../../work-entry/_line/lineTheme";

const LABEL = `shrink-0 ${TOOLBAR_LABEL}`;
const INPUT =
  `${CTL} outline-none ${INPUT_DISABLED}`;
const BTN_CLS =
  `${BTN_BASE} ${BTN_HOVER} h-10 px-4 ${TYPE.T4} disabled:cursor-not-allowed`;
const HEADER_CLS =
  TH;
const ROWNUM_CLS =
  TD_ROWNUM;
const TD_BASE = `${TD_TOKEN} py-2 text-center`;

const YMD_RE = /^\d{8}$/;

function missingProcsText(missing: MapCandidateRow["MissingProcs"]): string {
  if (!missing || missing.length === 0) return "";
  return missing.map((m) => `공정흐름${m.ProcTypeSeq}/공정${m.ProcSeq}`).join(", ");
}

/** 실계획 후보 테이블 (우) — FullMatch=1만 선택 가능 */
function CandidateGrid({
  rows,
  selectedSeq,
  onSelect,
  loading,
}: {
  rows: MapCandidateRow[];
  selectedSeq: string | null;
  onSelect: (row: MapCandidateRow) => void;
  loading: boolean;
}) {
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse whitespace-nowrap">
        <thead>
          <tr>
            <th className={HEADER_CLS} style={{ width: 30 }} />
            <th className={HEADER_CLS} style={{ width: 34 }}>선택</th>
            <th className={HEADER_CLS} style={{ minWidth: 110 }}>계획번호</th>
            <th className={HEADER_CLS} style={{ minWidth: 140 }}>품목명</th>
            <th className={HEADER_CLS} style={{ minWidth: 56 }}>계획{"\n"}수량</th>
            <th className={HEADER_CLS} style={{ minWidth: 150 }}>계획기간</th>
            <th className={HEADER_CLS} style={{ minWidth: 90 }}>기종</th>
            <th className={HEADER_CLS} style={{ minWidth: 70 }}>호기</th>
            <th className={HEADER_CLS} style={{ minWidth: 160 }}>매칭</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const selectable = r.FullMatch === 1;
            const selected = selectable && `${r.PoPProcSeq}-${r.ProdPlanSeq}` === selectedSeq;
            // 줄무늬는 쓰지 않는다 — 행 구분은 TD_BASE 의 border-b 가 한다(라인 5종과 동일).
            // 선택 표시는 배경 치환이 아니라 왼쪽 인셋 바다(KSDS §4.2① · R4 Critical C-1).
            return (
              <tr
                key={`${r.PoPProcSeq}-${r.ProdPlanSeq}`}
                onClick={() => selectable && onSelect(r)}
                className={selectable ? "cursor-pointer" : "cursor-not-allowed opacity-70"}
                style={zonePlanRowStyle(selected)}
              >
                <td className={ROWNUM_CLS}>{i + 1}</td>
                <td className={`${TD_BASE} p-0`}>
                  <input
                    type="radio"
                    readOnly
                    disabled={!selectable}
                    checked={selected}
                    className="pointer-events-none align-middle"
                    aria-label="후보 선택"
                  />
                </td>
                <td className={`${TD_BASE} text-left text-[13px] font-bold`}>
                  {r.ProdPlanNo}
                </td>
                <td className={`${TD_BASE} text-[12px]`}>
                  {r.ItemName}
                </td>
                <td className={`${TD_BASE} text-[13px]`}>
                  {formatQty(r.ProdQty)}
                </td>
                <td className={`${TD_BASE} text-[11px]`}>
                  {formatYmd(r.SrtDate)}~{formatYmd(r.EndDate)}
                </td>
                <td className={`${TD_BASE} text-[12px]`}>
                  {r.ModelName ?? ""}
                </td>
                <td className={`${TD_BASE} text-[12px]`}>
                  {r.SerialNo ?? ""}
                </td>
                <td className={`${TD_BASE} text-left`}>
                  {r.FullMatch === 1 ? (
                    <span className={BADGE_SUCCESS}>
                      전량매칭
                    </span>
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      <span className={BADGE_NEUTRAL}>
                        불일치
                      </span>
                      <span className={`whitespace-normal ${TYPE.T1} ${TEXT_SUB}`}>
                        {missingProcsText(r.MissingProcs)}
                      </span>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={9} className={`px-2 py-4 text-center ${TEXT_EMPTY}`}>
                가상지시를 선택하고 조회하세요
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

export function MappingTab({ factUnit, userSeq }: { factUnit: number; userSeq: number }) {
  const [orders, setOrders] = useState<VirtOrderRow[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<VirtOrderRow | null>(null);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [prodPlanNo, setProdPlanNo] = useState("");
  const [filterError, setFilterError] = useState<string | null>(null);

  const [candidates, setCandidates] = useState<MapCandidateRow[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidatesError, setCandidatesError] = useState(false);
  const [candidatesTruncated, setCandidatesTruncated] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<MapCandidateRow | null>(null);

  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [busy, setBusy] = useState(false);
  const searchSeqRef = useRef(0);

  const showMessage = (message: string, title?: string) => setDialog({ title, message });

  const reloadOrders = () => {
    setOrdersLoading(true);
    setOrdersError(false);
    return virtApi
      .orders({ factUnit, status: 1 })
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
    setSelectedCandidate(null);
    setCandidates([]);
    void reloadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [factUnit]);

  const runSearch = (order: VirtOrderRow) => {
    if (fromDate.trim() && !YMD_RE.test(fromDate.trim())) {
      setFilterError("기간 시작일은 YYYYMMDD 8자리로 입력하세요.");
      return Promise.resolve();
    }
    if (toDate.trim() && !YMD_RE.test(toDate.trim())) {
      setFilterError("기간 종료일은 YYYYMMDD 8자리로 입력하세요.");
      return Promise.resolve();
    }
    setFilterError(null);
    setCandidatesLoading(true);
    setCandidatesError(false);
    const seq = ++searchSeqRef.current;
    const params: Record<string, unknown> = { virtOrderSeq: order.VirtOrderSeq, factUnit };
    if (fromDate.trim()) params.fromDate = fromDate.trim();
    if (toDate.trim()) params.toDate = toDate.trim();
    if (prodPlanNo.trim()) params.prodPlanNo = prodPlanNo.trim();
    return virtApi
      .mapCandidates(params)
      .then((res) => {
        if (seq !== searchSeqRef.current) return;
        setCandidates(res.candidates ?? []);
        setCandidatesTruncated(Boolean((res as { truncated?: boolean }).truncated));
      })
      .catch(() => {
        if (seq !== searchSeqRef.current) return;
        setCandidatesError(true);
        setCandidates([]);
      })
      .finally(() => {
        if (seq !== searchSeqRef.current) return;
        setCandidatesLoading(false);
      });
  };

  const onSelectOrder = (row: VirtOrderRow) => {
    if (busy) return;
    setSelectedOrder(row);
    setSelectedCandidate(null);
    setCandidates([]);
    void runSearch(row);
  };

  const onSearchClick = () => {
    if (!selectedOrder) {
      showMessage("가상지시를 먼저 선택하여 주시기 바랍니다.");
      return;
    }
    setSelectedCandidate(null);
    void runSearch(selectedOrder);
  };

  const onSelectCandidate = (row: MapCandidateRow) => {
    if (busy) return;
    if (row.FullMatch !== 1) return;
    setSelectedCandidate(row);
  };

  const executeMap = async () => {
    if (!selectedOrder || !selectedCandidate || busy) return;
    setBusy(true);
    try {
      const res = await virtApi.map({
        virtOrderSeq: selectedOrder.VirtOrderSeq,
        prodPlanSeq: selectedCandidate.ProdPlanSeq,
        popProcSeq: selectedCandidate.PoPProcSeq,
        userSeq,
      });
      showMessage(`이관 실적 ${res.transferred}건이 이관되었습니다.`, "매핑 완료");
      const rows = await reloadOrders();
      const stillOpen = rows.find((r) => r.VirtOrderSeq === selectedOrder.VirtOrderSeq) ?? null;
      setSelectedCandidate(null);
      if (stillOpen) {
        setSelectedOrder(stillOpen);
        void runSearch(stillOpen);
      } else {
        setSelectedOrder(null);
        setCandidates([]);
      }
    } catch (err) {
      showMessage(err instanceof Error ? err.message : "매핑 요청에 실패했습니다.", "매핑 실패");
    } finally {
      setBusy(false);
    }
  };

  const onMapClick = () => {
    if (!selectedOrder || !selectedCandidate || busy) return;
    setDialog({
      title: "생산계획 매핑",
      message: `가상지시 ${selectedOrder.VirtOrderNo} → 생산계획 ${selectedCandidate.ProdPlanNo}\n이관 실적 ${selectedOrder.WorkCnt}건을 이관합니다.\n※ 작업중(미종료) 상태의 실적은 이관 후 실적등록 화면에도 작업중으로 표시됩니다.\n계속하시겠습니까?`,
      confirm: true,
      onYes: () => void executeMap(),
    });
  };

  const canMap = selectedOrder != null && selectedCandidate != null && !busy;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
      {/* 툴바 */}
      <div className={TOOLBAR}>
        <span className={`text-[13px] ${TEXT_SUB}`}>
          {selectedOrder
            ? `선택: ${selectedOrder.VirtOrderNo} (이관 실적 ${selectedOrder.WorkCnt}건)`
            : "좌측에서 가상지시를 선택하세요"}
        </span>
        {selectedCandidate ? (
          <span className={`${TYPE.T3_BOLD} ${TEXT_INFO}`}>
            → {selectedCandidate.ProdPlanNo}
          </span>
        ) : null}
        <button type="button" onClick={onMapClick} disabled={!canMap} className={`${BTN_CLS} ml-auto w-[140px]`}>
          {busy ? "처리 중…" : "매핑 실행"}
        </button>
      </div>

      {/* 2패널 */}
      <div className="flex min-h-0 flex-1 gap-1.5">
        <GroupBox title="가상지시 목록" className="w-[420px] shrink-0">
          {ordersError ? (
            <p className={`p-3 ${TEXT_ERROR}`}>가상지시 로딩 실패</p>
          ) : (
            <VirtOrderGrid
              rows={orders}
              selectedSeq={selectedOrder?.VirtOrderSeq ?? null}
              onSelect={onSelectOrder}
              loading={ordersLoading}
            />
          )}
        </GroupBox>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
          {/* 필터 폼 */}
          <div className={TOOLBAR}>
            <span className={LABEL}>기간</span>
            <input
              className={`${INPUT} w-[100px]`}
              placeholder="YYYYMMDD"
              maxLength={8}
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <span className={`text-[13px] ${TEXT_SUB}`}>~</span>
            <input
              className={`${INPUT} w-[100px]`}
              placeholder="YYYYMMDD"
              maxLength={8}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
            <span className={`${LABEL} ml-2`}>계획번호</span>
            <input
              className={`${INPUT} w-[150px]`}
              value={prodPlanNo}
              onChange={(e) => setProdPlanNo(e.target.value)}
            />
            <button type="button" onClick={onSearchClick} className={`${BTN_CLS} w-[80px]`}>
              조회
            </button>
            {filterError ? <span className={`${TEXT_ERROR} font-bold`}>{filterError}</span> : null}
          </div>

          <GroupBox title="실계획 후보 (전량매칭만 선택 가능)" className="min-h-0 flex-1">
            {candidatesTruncated ? (
              <p className={`px-3 pt-2 text-[12px] ${TEXT_AMBER}`}>
                후보가 500건을 초과해 일부만 표시합니다 — 기간·계획번호로 좁혀주세요.
              </p>
            ) : null}
            {candidatesError ? (
              <p className={`p-3 ${TEXT_ERROR}`}>실계획 후보 로딩 실패</p>
            ) : (
              <CandidateGrid
                rows={candidates}
                selectedSeq={selectedCandidate ? `${selectedCandidate.PoPProcSeq}-${selectedCandidate.ProdPlanSeq}` : null}
                onSelect={onSelectCandidate}
                loading={candidatesLoading}
              />
            )}
          </GroupBox>
        </div>
      </div>

      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}

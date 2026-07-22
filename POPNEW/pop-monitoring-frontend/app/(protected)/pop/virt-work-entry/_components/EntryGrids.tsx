// app/(protected)/pop/virt-work-entry/_components/EntryGrids.tsx
// 실적등록 탭 그리드 3종(가상지시목록/공정목록/투입작업자) + 시작 작업자 선택 다이얼로그.
// 셀 구조는 ../../work-entry/_components/grids.tsx의 SS6/SS3/SS5 패턴을 참고해 새로 작성.

"use client";

import { useState } from "react";
import type { VirtOrderRow, VirtProcRow, VirtWorkerRow, WorkerPairRow } from "../_lib/types";
import { ERP_COLORS, procStatusCellColor } from "../../work-entry/_lib/colors";

const HEADER_CLS =
  "sticky top-0 z-10 border border-[#aab4c0] bg-[#dce7f3] px-1 py-1 text-center text-[12px] font-bold text-[#1b2430]";
const ROWNUM_CLS =
  "border border-[#c3c9d1] bg-[#eef0f3] px-1 text-center text-[11px] text-[#5b6470]";
const TD_BASE = "border border-[#c3c9d1] px-1.5 py-2 text-center align-middle";

function cellStyle(bg: string, fg = "#000000") {
  return { backgroundColor: bg, color: fg };
}

/** YYYYMMDD → YYYY-MM-DD */
export function formatYmd(v: string | null | undefined): string {
  if (!v) return "";
  const s = String(v).trim();
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}

/** HHMM → HH:MM */
export function formatHm(v: string | null | undefined): string {
  if (!v) return "";
  const s = String(v).trim();
  return /^\d{4}$/.test(s) ? `${s.slice(0, 2)}:${s.slice(2, 4)}` : s;
}

export function formatQty(v: number | null | undefined): string {
  return v == null ? "" : String(v);
}

const WORK_STATUS_LABEL: Record<number, string> = {
  2000278001: "작업중",
  2000278002: "중단",
  2000278003: "자동종료",
  2000278004: "완료",
};

export function workStatusLabel(v: number | null | undefined): string {
  if (v == null) return "미진행";
  return WORK_STATUS_LABEL[v] ?? String(v);
}

/** 가상지시 목록 (좌) */
export function VirtOrderGrid({
  rows,
  selectedSeq,
  onSelect,
  loading,
}: {
  rows: VirtOrderRow[];
  selectedSeq: number | null;
  onSelect: (row: VirtOrderRow) => void;
  loading: boolean;
}) {
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse whitespace-nowrap">
        <thead>
          <tr>
            <th className={HEADER_CLS} style={{ width: 30 }} />
            <th className={HEADER_CLS} style={{ minWidth: 130 }}>지시번호</th>
            <th className={HEADER_CLS} style={{ minWidth: 90 }}>기종</th>
            <th className={HEADER_CLS} style={{ minWidth: 70 }}>호기</th>
            <th className={HEADER_CLS} style={{ minWidth: 54 }}>계획{"\n"}수량</th>
            <th className={HEADER_CLS} style={{ minWidth: 54 }}>실적{"\n"}건수</th>
            <th className={HEADER_CLS} style={{ minWidth: 84 }}>최근작업일</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const selected = r.VirtOrderSeq === selectedSeq;
            const bg = selected ? ERP_COLORS.selected : ERP_COLORS.cellDefault;
            return (
              <tr key={r.VirtOrderSeq} onClick={() => onSelect(r)} className="cursor-pointer">
                <td className={ROWNUM_CLS}>{i + 1}</td>
                <td className={`${TD_BASE} text-[13px] font-bold`} style={cellStyle(bg)}>
                  {r.VirtOrderNo}
                </td>
                <td className={`${TD_BASE} text-[13px] font-bold`} style={cellStyle(bg)}>
                  {r.ModelName ?? ""}
                </td>
                <td className={`${TD_BASE} text-[12px]`} style={cellStyle(bg)}>
                  {r.SerialNo ?? ""}
                </td>
                <td className={`${TD_BASE} text-[13px]`} style={cellStyle(bg)}>
                  {formatQty(r.PlannedQty)}
                </td>
                <td className={`${TD_BASE} text-[13px]`} style={cellStyle(bg)}>
                  {r.WorkCnt}
                </td>
                <td className={`${TD_BASE} text-[11px]`} style={cellStyle(bg)}>
                  {formatYmd(r.LastWorkDate)}
                </td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-2 py-4 text-center text-[12px] text-[#8a93a0]">
                발행된(OPEN) 가상지시가 없습니다
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/** 공정 목록 (중) — WorkStatus별 색상 = work-entry/_lib/colors 재사용 */
export function VirtProcGrid({
  rows,
  selectedSerl,
  onSelect,
  actualQtyOverride,
  onActualQtyChange,
  loading,
}: {
  rows: VirtProcRow[];
  selectedSerl: number | null;
  onSelect: (row: VirtProcRow) => void;
  actualQtyOverride: Record<number, string>;
  onActualQtyChange: (row: VirtProcRow, value: string) => void;
  loading: boolean;
}) {
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse whitespace-nowrap">
        <thead>
          <tr>
            <th className={HEADER_CLS} style={{ width: 30 }} />
            <th className={HEADER_CLS} style={{ minWidth: 70 }}>진행상태</th>
            <th className={HEADER_CLS} style={{ minWidth: 90 }}>공정흐름</th>
            <th className={HEADER_CLS} style={{ minWidth: 160 }}>공정명</th>
            <th className={HEADER_CLS} style={{ minWidth: 56 }}>실적수량</th>
            <th className={HEADER_CLS} style={{ minWidth: 40 }}>인원</th>
            <th className={HEADER_CLS} style={{ minWidth: 96 }}>시작일시</th>
            <th className={HEADER_CLS} style={{ minWidth: 96 }}>종료일시</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const selected = r.VirtProcSerl === selectedSerl;
            const label = workStatusLabel(r.WorkStatus);
            const status = procStatusCellColor(r.WorkStatus, label);
            const rowBg = selected ? ERP_COLORS.selected : ERP_COLORS.cellDefault;
            const qtyValue =
              actualQtyOverride[r.VirtProcSerl] ??
              (r.ActualQty != null ? String(r.ActualQty) : "0");
            return (
              <tr key={r.VirtProcSerl} onClick={() => onSelect(r)} className="cursor-pointer">
                <td className={ROWNUM_CLS}>{i + 1}</td>
                <td className={`${TD_BASE} text-[13px] font-bold`} style={cellStyle(status.bg, status.fg)}>
                  {label}
                </td>
                <td className={`${TD_BASE} text-[12px]`} style={cellStyle(rowBg)}>
                  {r.ProcTypeProcNo ?? ""}
                </td>
                <td className={`${TD_BASE} text-left text-[13px] font-bold`} style={cellStyle(rowBg)}>
                  {r.ProcName ?? ""}
                </td>
                <td
                  className={`${TD_BASE} p-0`}
                  style={cellStyle("#FFFFFF")}
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="number"
                    min={0}
                    value={qtyValue}
                    onChange={(e) => onActualQtyChange(r, e.target.value)}
                    className="h-full w-full min-w-[52px] bg-transparent px-1 py-2 text-center text-[13px] font-bold outline-none focus:bg-[#fffbe6]"
                    aria-label="실적수량"
                  />
                </td>
                <td className={`${TD_BASE} text-[13px]`} style={cellStyle(rowBg)}>
                  {r.ToTWorkerCNT ?? ""}
                </td>
                <td className={`${TD_BASE} text-[11px]`} style={cellStyle(rowBg)}>
                  {formatYmd(r.WorkingSTDate)} {formatHm(r.WorkingSTTime)}
                </td>
                <td className={`${TD_BASE} text-[11px]`} style={cellStyle(rowBg)}>
                  {formatYmd(r.WorkingENDDate)} {formatHm(r.WorkingENDTime)}
                </td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-2 py-4 text-center text-[12px] text-[#8a93a0]">
                공정 없음 — 가상지시를 선택하세요
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/** 투입 작업자 (우) — 읽기 전용 (개별 삭제는 v1 범위 외, 공정 단위 삭제만 지원) */
export function VirtWorkerGrid({
  rows,
  loading,
}: {
  rows: VirtWorkerRow[];
  loading: boolean;
}) {
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse whitespace-nowrap">
        <thead>
          <tr>
            <th className={HEADER_CLS} style={{ width: 30 }} />
            <th className={HEADER_CLS} style={{ minWidth: 72 }}>작업자</th>
            <th className={HEADER_CLS} style={{ minWidth: 84 }}>작업일자</th>
            <th className={HEADER_CLS} style={{ minWidth: 48 }}>시작</th>
            <th className={HEADER_CLS} style={{ minWidth: 48 }}>종료</th>
            <th className={HEADER_CLS} style={{ minWidth: 48 }}>총시간</th>
            <th className={HEADER_CLS} style={{ minWidth: 48 }}>실적수량</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            // 실데이터 관행: ProcErrorYN은 '0'/'1' 코드 ('Y/N' 아님 — .206 실측)
            const hasError = (r.ProcErrorYN ?? "").trim() === "1";
            const fg = hasError ? ERP_COLORS.error : "#000000";
            const td = `${TD_BASE} text-[13px] font-bold`;
            return (
              <tr key={`${r.WorkSerl}-${r.EmpSerl}-${i}`}>
                <td className={ROWNUM_CLS}>{i + 1}</td>
                <td className={td} style={cellStyle(ERP_COLORS.cellDefault, fg)}>{r.EmpName ?? ""}</td>
                <td className={td} style={cellStyle(ERP_COLORS.cellDefault, fg)}>{formatYmd(r.WorkingDate)}</td>
                <td className={td} style={cellStyle(ERP_COLORS.cellDefault, fg)}>{formatHm(r.WorkingHourFr)}</td>
                <td className={td} style={cellStyle(ERP_COLORS.cellDefault, fg)}>{formatHm(r.WorkingHourTo)}</td>
                <td className={td} style={cellStyle(ERP_COLORS.cellDefault, fg)}>{r.TotalWorkingHour ?? ""}</td>
                <td className={td} style={cellStyle(ERP_COLORS.cellDefault, fg)}>{formatQty(r.ActualQty)}</td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-2 py-4 text-center text-[12px] text-[#8a93a0]">
                투입 작업자 없음
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/**
 * 시작 다이얼로그 — 기존 /api/at/pop-work-entry/workers?factUnit= (WorkerPairRow, 2단 배치)를
 * 단일 목록으로 펼쳐 체크박스로 선택. 확인 시 선택된 EmpSeq 배열을 반환.
 */
export function WorkerStartDialog({
  pairs,
  onConfirm,
  onCancel,
  busy,
}: {
  pairs: WorkerPairRow[];
  onConfirm: (empSeqs: number[]) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const flat: { empSeq: number; empName: string }[] = [];
  for (const p of pairs) {
    if (p.LeftEmpSeq != null && p.LeftEmpName) flat.push({ empSeq: p.LeftEmpSeq, empName: p.LeftEmpName });
    if (p.RightEmpSeq != null && p.RightEmpName) flat.push({ empSeq: p.RightEmpSeq, empName: p.RightEmpName });
  }
  // 컨트롤드 상태로 관리 — 부모 리렌더(예: 다른 입력 필드 타이핑)에도 체크 선택이
  // 유실되지 않도록 로컬 state에 보관(immutable 갱신, 부모 재렌더 시에도 동일 인스턴스 유지)
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const toggle = (empSeq: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(empSeq)) next.delete(empSeq);
      else next.add(empSeq);
      return next;
    });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="flex h-[70vh] w-[340px] flex-col border border-[#8d949e] bg-[#f5f5f7] shadow-2xl">
        <div className="shrink-0 border-b border-[#c9ced5] bg-[#2e4a6b] px-3 py-1.5 text-[13px] font-bold text-white">
          작업자 선택 (시작)
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-2">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={HEADER_CLS} style={{ width: 30 }} />
                <th className={HEADER_CLS}>작업자</th>
              </tr>
            </thead>
            <tbody>
              {flat.map((w) => (
                <tr key={w.empSeq}>
                  <td
                    className="w-[30px] cursor-pointer border border-[#c3c9d1] bg-white text-center"
                    onClick={() => toggle(w.empSeq)}
                  >
                    <input
                      type="checkbox"
                      readOnly
                      checked={selected.has(w.empSeq)}
                      className="pointer-events-none align-middle"
                    />
                  </td>
                  <td
                    className="cursor-pointer border border-[#c3c9d1] bg-white px-2 py-1.5 text-[13px]"
                    onClick={() => toggle(w.empSeq)}
                  >
                    {w.empName}
                  </td>
                </tr>
              ))}
              {flat.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-2 py-4 text-center text-[12px] text-[#8a93a0]">
                    작업자 없음
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="flex shrink-0 justify-center gap-2 border-t border-[#d7dbe0] px-3 py-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirm([...selected])}
            className="min-w-[84px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 py-1.5 text-[13px] font-bold hover:from-[#f2f6fb] hover:to-[#cfd6de] active:translate-y-px disabled:opacity-50"
          >
            확인
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="min-w-[84px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 py-1.5 text-[13px] font-bold hover:from-[#f2f6fb] hover:to-[#cfd6de] active:translate-y-px"
          >
            취소
          </button>
        </div>
      </div>
    </div>
  );
}

// app/(protected)/pop/work-entry/_line/lineGrids.tsx
// 라인 전용 페이지 표 5종 재현: 작업구역 / 작업자 선택 / 투입 작업자 / 생산계획 / 공정
// 디자인 정본: scratchpad/design/R3-Line.dc.html(CP/FE/RD) · R3-AT.dc.html(AT)
//
// 데이터 매핑·상태 계산 로직은 ../_components/grids.tsx(기존 통합 페이지용)와 동일한 소스
// (../_lib/colors.ts, ../_lib/constants.ts, ../_lib/types.ts)를 그대로 재사용한다 — 색 계산
// 공식이나 행 데이터 스키마를 다시 정의하지 않는다. 바뀌는 것은 오직 화면 표현(레이아웃·타이포·
// 선택 표시 방식)이며, 클릭/토글/입력 등 상호작용 콜백 계약은 기존 그리드와 동일하게 맞춘다.
//
// 상태 표현 변경(목업 R3 규칙): "행 전체 채우기" 폐기 → 상태는 작은 칩(chip)에만 색을 칠하고,
// 그 행이 "지금 선택된 항목"이라는 사실은 별도의 왼쪽 인셋 바(zonePlanRowStyle/procRowStyle/
// workerRowStyle)로 표시한다. 칩 글자색은 대비 실측에 따라 항상 검정 고정(chipStyle).
//
// 컬럼 폭 조절: 헤더의 열 경계마다 <ResizeHandle>을 붙여 실제 드래그로 폭을 바꿀 수 있게 한다
// (목업 주석: "열 폭은 드래그로 조절 가능 — 구현 시 JS 리사이저"). 규칙은 "마지막 열 제외 전부"
// — 목업 5종 표 전체를 대조해 이 규칙 하나로 모든 rsz 배치가 설명된다.

"use client";

import { useRef, useState } from "react";
import type {
  ZoneRow,
  WorkerPairRow,
  PlanRow,
  ProcRow,
  ProcWorkerRow,
} from "../_lib/types";
import { ERP_COLORS } from "../_lib/colors";
import { formatYmd, formatQty } from "../_lib/constants";
import {
  TH,
  TD_BASE,
  CHIP_BASE,
  CHIPFLAG_BASE,
  RESIZE_HANDLE,
  QTY_INPUT,
  SUB,
  WARN,
  INK,
  EMPTY_TEXT,
  zonePlanRowStyle,
  procRowStyle,
  workerRowStyle,
  chipStyle,
  resolvePlanStatus,
  procStatusColorLine,
} from "./lineTheme";

/* ---------- 내부 공용 부품 (그리드 5종이 공유) ---------- */

/** 컬럼 폭 상태 — 초기값은 목업 실측 px, 드래그로 변경 가능(고정 아님) */
function useColWidths(initial: number[]) {
  const [widths, setWidths] = useState<number[]>(initial);
  const resize = (idx: number, dx: number) =>
    setWidths((prev) => prev.map((w, i) => (i === idx ? Math.max(28, w + dx) : w)));
  return { widths, resize };
}

/** 열 경계 드래그 핸들 — cursor:col-resize, pointer capture로 요소 밖까지 드래그 추적 */
function ResizeHandle({ onResize }: { onResize: (dx: number) => void }) {
  const lastX = useRef(0);
  return (
    <span
      aria-hidden
      role="presentation"
      className={RESIZE_HANDLE}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        e.stopPropagation();
        lastX.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (e.buttons !== 1) return;
        const dx = e.clientX - lastX.current;
        if (dx !== 0) {
          onResize(dx);
          lastX.current = e.clientX;
        }
      }}
    />
  );
}

/** 표 헤더 셀 — 마지막 열이 아니면 리사이즈 핸들을 붙인다(목업 전 표 공통 규칙) */
function Th({
  children,
  isLast,
  onResize,
  className = "",
}: {
  children?: React.ReactNode;
  isLast: boolean;
  onResize?: (dx: number) => void;
  className?: string;
}) {
  return (
    <th className={`${TH} relative ${className}`}>
      {children}
      {!isLast && onResize ? <ResizeHandle onResize={onResize} /> : null}
    </th>
  );
}

/** 체크 표시 박스 — 실제 클릭은 부모 td/tr가 받는다(원화면 관례 그대로, 여기서는 표시 전용) */
function Chk({ checked }: { checked: boolean }) {
  return (
    <span
      className="relative inline-block h-4 w-4 shrink-0 rounded-[2px] bg-white align-middle"
      style={{ border: `1.5px solid ${INK}` }}
    >
      {checked ? (
        <span
          aria-hidden
          className="absolute left-[3px] top-[1px] h-[8px] w-[4px]"
          style={{ borderBottom: `2px solid ${INK}`, borderRight: `2px solid ${INK}`, transform: "rotate(40deg)" }}
        />
      ) : null}
    </span>
  );
}

function ChipFlag({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className={CHIPFLAG_BASE} style={chipStyle(ERP_COLORS.error)}>
      Y
    </span>
  );
}

function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        className="px-2 py-6 text-center text-[12px] font-semibold"
        style={{ color: EMPTY_TEXT }}
      >
        {text}
      </td>
    </tr>
  );
}

const TD_P = `h-10 ${TD_BASE} text-[13px]`;
const TD_C = `${TD_P} text-center`;

/* ---------- SS1 작업장(구역) — 단일 열, 리사이즈 없음 ---------- */

export function ZoneGridLine({
  rows,
  selectedSeq,
  onSelect,
  loading,
}: {
  rows: ZoneRow[];
  selectedSeq: number | null;
  onSelect: (row: ZoneRow) => void;
  loading: boolean;
}) {
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse whitespace-nowrap">
        <thead>
          <tr>
            <Th isLast>작업구역</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const selected = r.ProcLocSeq === selectedSeq;
            return (
              <tr
                key={r.ProcLocSeq}
                onClick={() => onSelect(r)}
                className="cursor-pointer"
                style={zonePlanRowStyle(selected)}
              >
                <td className={`${TD_P} text-[15px] font-bold`}>{r.ProcLocName}</td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? <EmptyRow colSpan={1} text="작업구역 없음" /> : null}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- SS2 작업자 선택 (2단 배치) ---------- */

export function WorkerSelectGridLine({
  rows,
  selected,
  onToggle,
  loading,
}: {
  rows: WorkerPairRow[];
  selected: Set<string>; // "empSeq"
  onToggle: (empSeq: number) => void;
  loading: boolean;
}) {
  const { widths, resize } = useColWidths([24, 108, 24, 108]);

  const cellPair = (empSeq: number | null | undefined, name: string | null | undefined) => {
    if (empSeq == null || !name) {
      return (
        <>
          <td className={TD_C} />
          <td className={TD_P} />
        </>
      );
    }
    const isSel = selected.has(String(empSeq));
    return (
      <>
        <td className={TD_C} onClick={() => onToggle(empSeq)}>
          <Chk checked={isSel} />
        </td>
        <td className={`${TD_P} cursor-pointer text-[15px] font-bold`} onClick={() => onToggle(empSeq)}>
          {name}
        </td>
      </>
    );
  };

  return (
    <div className="h-full overflow-auto">
      <table className="w-full table-fixed border-collapse whitespace-nowrap">
        <colgroup>
          {widths.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <Th isLast={false} onResize={(dx) => resize(0, dx)} />
            <Th isLast={false} onResize={(dx) => resize(1, dx)}>
              작업자
            </Th>
            <Th isLast={false} onResize={(dx) => resize(2, dx)} />
            <Th isLast>작업자</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            // 목업 규칙: 좌/우 중 한 명이라도 선택돼 있으면 행 전체를 CI 인셋으로 표시
            // (개별 선택 여부는 각자의 체크 표시로 구분 — Chk checked 참고)
            const leftSel = r.LeftEmpSeq != null && selected.has(String(r.LeftEmpSeq));
            const rightSel = r.RightEmpSeq != null && selected.has(String(r.RightEmpSeq));
            return (
              <tr key={`${r.LeftEmpSeq}-${r.RightEmpSeq}-${i}`} style={workerRowStyle(leftSel || rightSel)}>
                {cellPair(r.LeftEmpSeq, r.LeftEmpName)}
                {cellPair(r.RightEmpSeq, r.RightEmpName)}
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? <EmptyRow colSpan={4} text="작업자 없음" /> : null}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- SS5 투입 작업자 (더블클릭 = 시간수정 팝업) ---------- */

export function ProcWorkerGridLine({
  atMode = true,
  rows,
  selected,
  onToggle,
  onRowDoubleClick,
  loading,
}: {
  atMode?: boolean;
  rows: ProcWorkerRow[];
  selected: Set<string>; // "workSeq-workSerl-empSerl"
  onToggle: (key: string) => void;
  onRowDoubleClick?: (row: ProcWorkerRow) => void;
  loading: boolean;
}) {
  const initial = atMode ? [24, 64, 76, 42, 42, 40, 48] : [24, 64, 76, 42, 42, 40];
  const { widths, resize } = useColWidths(initial);
  const rowKey = (r: ProcWorkerRow) => `${r.WorkSeq}-${r.WorkSerl}-${r.EmpSerl}`;
  const lastIdx = widths.length - 1;

  return (
    <div className="h-full overflow-auto">
      <table className="w-full table-fixed border-collapse whitespace-nowrap">
        <colgroup>
          {widths.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <Th isLast={lastIdx === 0} onResize={(dx) => resize(0, dx)} />
            <Th isLast={lastIdx === 1} onResize={(dx) => resize(1, dx)}>
              작업자
            </Th>
            <Th isLast={lastIdx === 2} onResize={(dx) => resize(2, dx)}>
              작업일자
            </Th>
            <Th isLast={lastIdx === 3} onResize={(dx) => resize(3, dx)}>
              시작
            </Th>
            <Th isLast={lastIdx === 4} onResize={(dx) => resize(4, dx)}>
              종료
            </Th>
            <Th isLast={lastIdx === 5} onResize={(dx) => resize(5, dx)}>
              공정
              <br />
              이상
            </Th>
            {atMode ? (
              <Th isLast>
                실적
                <br />
                수량
              </Th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const key = rowKey(r);
            const isSel = selected.has(key);
            const hasError = (r.ProcErrorState ?? "") !== "";
            return (
              <tr
                key={key}
                onClick={() => onToggle(key)}
                onDoubleClick={() => onRowDoubleClick?.(r)}
                className="cursor-pointer"
                style={workerRowStyle(isSel)}
              >
                <td className={TD_C}>
                  <Chk checked={isSel} />
                </td>
                <td className={`${TD_P} text-[15px] font-bold`}>{r.EmpName ?? ""}</td>
                <td className={TD_C}>{formatYmd(r.WorkingDate)}</td>
                <td className={TD_C}>{r.WorkingHourFr ?? ""}</td>
                <td className={TD_C}>{r.WorkingHourTo ?? ""}</td>
                <td className={TD_C} style={hasError ? { color: ERP_COLORS.error } : undefined}>
                  {r.ProcErrorState ?? ""}
                </td>
                {atMode ? <td className={`${TD_P} text-right`}>{formatQty(r.ActualQty)}</td> : null}
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <EmptyRow colSpan={atMode ? 7 : 6} text="투입 작업자 없음" />
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- SS6 생산계획 목록 ---------- */

export function PlanGridLine({
  atMode = true,
  rows,
  selectedSeq,
  onSelect,
  loading,
}: {
  atMode?: boolean;
  rows: PlanRow[];
  selectedSeq: number | null;
  onSelect: (row: PlanRow) => void;
  loading: boolean;
}) {
  const initial = atMode ? [96, 66, 76, 56, 64, 64] : [96, 60, 56, 64];
  const { widths, resize } = useColWidths(initial);
  const lastIdx = widths.length - 1;

  return (
    <div className="h-full overflow-auto">
      <table className="w-full table-fixed border-collapse whitespace-nowrap">
        <colgroup>
          {widths.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <Th isLast={lastIdx === 0} onResize={(dx) => resize(0, dx)}>
              생산계획번호
            </Th>
            <Th isLast={lastIdx === 1} onResize={(dx) => resize(1, dx)}>
              {atMode ? "제품명" : "기종"}
            </Th>
            {atMode ? (
              <>
                <Th isLast={lastIdx === 2} onResize={(dx) => resize(2, dx)}>
                  제품품번
                </Th>
                <Th isLast={lastIdx === 3} onResize={(dx) => resize(3, dx)}>
                  계획
                  <br />
                  수량
                </Th>
                <Th isLast={lastIdx === 4} onResize={(dx) => resize(4, dx)}>
                  실적수량
                  <br />
                  (최소)
                </Th>
              </>
            ) : (
              <Th isLast={lastIdx === 2} onResize={(dx) => resize(2, dx)}>
                호기
              </Th>
            )}
            <Th isLast>진행상태</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const selected = r.ProdPlanSeq === selectedSeq;
            // 결함2 — SP가 '중단'을 '공정이상'으로 승격하는 문제를 HasProcError로 재판정
            // (lineTheme.ts resolvePlanStatus 주석 참고). 라벨도 원본 WorkStatusName이 아니라
            // 재판정 결과(status.label)를 그린다.
            const status = resolvePlanStatus(r.WorkStatusName, r.HasProcError);
            return (
              <tr
                key={r.ProdPlanSeq}
                onClick={() => onSelect(r)}
                className="cursor-pointer"
                style={zonePlanRowStyle(selected)}
              >
                <td className={`${TD_C} font-bold`}>{r.ProdPlanNo}</td>
                <td className={`${TD_C} font-bold`}>{r.ModelName ?? ""}</td>
                {atMode ? (
                  <>
                    <td className={TD_C}>{r.ItemNo ?? ""}</td>
                    <td className={`${TD_C} font-bold`}>{formatQty(r.PlannedQty)}</td>
                    <td className={`${TD_C} font-bold`}>{formatQty(r.ActualQty)}</td>
                  </>
                ) : (
                  <td className={`${TD_C} font-bold`}>{r.SerialNo ?? ""}</td>
                )}
                <td className={TD_C}>
                  {status ? (
                    <span className={CHIP_BASE} style={chipStyle(status.bg)}>
                      {status.label}
                    </span>
                  ) : null}
                </td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <EmptyRow colSpan={atMode ? 6 : 4} text="생산계획 없음 — 작업구역을 선택하세요" />
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- SS3 공정 목록 ---------- */

export function ProcGridLine({
  atMode = true,
  rows,
  selectedKey,
  onSelect,
  actualQtyOverride,
  onActualQtyChange,
  loading,
}: {
  atMode?: boolean;
  rows: ProcRow[];
  selectedKey: string | null;
  onSelect: (row: ProcRow) => void;
  actualQtyOverride: Record<string, string>;
  onActualQtyChange: (row: ProcRow, value: string) => void;
  loading: boolean;
}) {
  const initial = atMode
    ? [68, 44, 130, 160, 48, 56, 48, 88, 88, 88, 64]
    : [68, 44, 130, 160, 88, 88, 88, 64];
  const { widths, resize } = useColWidths(initial);
  const lastIdx = widths.length - 1;
  const procKey = (r: ProcRow) => `${r.ProcTypeSeq}-${r.ProcSeq}`;

  return (
    <div className="h-full overflow-auto">
      <table className="w-full table-fixed border-collapse whitespace-nowrap">
        <colgroup>
          {widths.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <Th isLast={lastIdx === 0} onResize={(dx) => resize(0, dx)}>
              진행상태
            </Th>
            <Th isLast={lastIdx === 1} onResize={(dx) => resize(1, dx)}>
              공정
              <br />
              이상
            </Th>
            <Th isLast={lastIdx === 2} onResize={(dx) => resize(2, dx)}>
              공정흐름
            </Th>
            <Th isLast={lastIdx === 3} onResize={(dx) => resize(3, dx)}>
              공정
            </Th>
            {atMode ? (
              <>
                <Th isLast={lastIdx === 4} onResize={(dx) => resize(4, dx)}>
                  계획
                  <br />
                  수량
                </Th>
                <Th isLast={lastIdx === 5} onResize={(dx) => resize(5, dx)}>
                  실적
                  <br />
                  수량
                </Th>
                <Th isLast={lastIdx === 6} onResize={(dx) => resize(6, dx)}>
                  완성
                  <br />
                  수량
                </Th>
              </>
            ) : null}
            <Th isLast={lastIdx === (atMode ? 7 : 4)} onResize={(dx) => resize(atMode ? 7 : 4, dx)}>
              계획시작일자
            </Th>
            <Th isLast={lastIdx === (atMode ? 8 : 5)} onResize={(dx) => resize(atMode ? 8 : 5, dx)}>
              최초시작일자
            </Th>
            <Th isLast={lastIdx === (atMode ? 9 : 6)} onResize={(dx) => resize(atMode ? 9 : 6, dx)}>
              최종종료일자
            </Th>
            <Th isLast>
              총작업
              <br />
              시간
            </Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const key = procKey(r);
            const selected = key === selectedKey;
            const hasErrorFlag = (r.ProcErrorYN ?? "") !== "";
            // 결함2 — 이 표는 SP가 이미 '중단'/'공정이상'을 구분해 주므로 라벨은 그대로 두고
            // 색만 새 규칙(중단=노랑/공정이상=빨강)으로 맞춘다(lineTheme.ts procStatusColorLine).
            const status = procStatusColorLine(r.WorkStatus, r.WorkStatusName);
            const statusLabel = r.WorkStatusName || "미진행";
            const qtyValue =
              actualQtyOverride[key] ?? (r.ActualQty != null ? String(r.ActualQty) : "0");
            return (
              <tr
                key={key}
                onClick={() => onSelect(r)}
                className="cursor-pointer"
                style={procRowStyle(selected)}
              >
                <td className={TD_C}>
                  <span className={CHIP_BASE} style={chipStyle(status.bg)}>
                    {statusLabel}
                  </span>
                </td>
                <td className={TD_C}>
                  <ChipFlag show={hasErrorFlag} />
                </td>
                <td className={TD_P}>{r.ProcTypeName ?? ""}</td>
                <td className={`${TD_P} font-bold`}>{r.ProcName ?? ""}</td>
                {atMode ? (
                  <>
                    <td className={`${TD_P} text-right`}>{formatQty(r.PlannedQty)}</td>
                    <td className="h-10 box-border border-b border-[#78838f] p-0 align-middle" onClick={(e) => e.stopPropagation()}>
                      <div className="flex h-full flex-col items-end justify-center gap-0 px-2">
                        <input
                          type="number"
                          min={0}
                          value={qtyValue}
                          onChange={(e) => onActualQtyChange(r, e.target.value)}
                          className={QTY_INPUT}
                          aria-label="실적수량"
                        />
                        <span
                          className="block whitespace-nowrap text-[11px] font-semibold leading-[1.2]"
                          style={{ color: WARN }}
                        >
                          계획수량 초과 불가
                        </span>
                      </div>
                    </td>
                    <td className={`${TD_P} text-right`}>{formatQty(r.CompletedQty)}</td>
                  </>
                ) : null}
                <td className={TD_C} style={{ color: SUB }}>
                  {formatYmd(r.StartDate)}
                </td>
                <td className={TD_C} style={{ color: SUB }}>
                  {formatYmd(r.WorkingSTDate)}
                </td>
                <td className={TD_C} style={{ color: SUB }}>
                  {formatYmd(r.WorkingENDDate)}
                </td>
                <td className={`${TD_P} text-right`}>{r.TotalWorkingHour ?? ""}</td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <EmptyRow colSpan={atMode ? 11 : 8} text="공정 없음 — 생산계획을 선택하세요" />
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

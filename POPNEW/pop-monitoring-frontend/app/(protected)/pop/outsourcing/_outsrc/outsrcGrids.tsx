// 외주 화면 표 2종 — 작업지시 / 공정
//
// ★ 디자인 정본은 라인 전용 페이지와 **같은 것**을 쓴다(`../../work-entry/_line/lineTheme`).
//   현장 작업자가 이미 라인 화면에 익숙하므로, 외주만 다른 모양이면 그 자체가 오조작 원인이다.
//   색·타이포·표 규칙(TH/TD·칩·선택 인셋 바·열 폭 드래그)을 전부 그대로 계승한다.
//
// 표 내부 부품(useColWidths·ResizeHandle·Th·EmptyRow)은 `lineGrids.tsx` 안에 갇혀 있어
//   (export 되지 않았다) 여기에 사본을 둔다. **스타일 상수는 사본을 만들지 않는다** —
//   그쪽이 바뀌면 이 화면도 함께 바뀌어야 하기 때문이다.
"use client";

import { useRef, useState } from "react";
import {
  TH,
  TD_BASE,
  CHIP_BASE,
  RESIZE_HANDLE,
  EMPTY_TEXT,
  zonePlanRowStyle,
  procRowStyle,
  chipStyle,
} from "../../work-entry/_line/lineTheme";
import { t } from "./terms";
import { WORK_STATUS, WORK_STATUS_LABEL } from "./types";
import type { VirtOrderRow, VirtProcRow } from "./types";
import { OUTSRC_PAGES } from "@/lib/auth/outsrcProfiles";

/* ---------- 내부 공용 부품 (lineGrids.tsx 사본) ---------- */

function useColWidths(initial: number[]) {
  const [widths, setWidths] = useState<number[]>(initial);
  const resize = (idx: number, dx: number) =>
    setWidths((prev) => prev.map((w, i) => (i === idx ? Math.max(28, w + dx) : w)));
  return { widths, resize };
}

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

function Th({
  children,
  isLast,
  onResize,
}: {
  children?: React.ReactNode;
  isLast: boolean;
  onResize?: (dx: number) => void;
}) {
  return (
    <th className={`${TH} relative`}>
      {children}
      {!isLast && onResize ? <ResizeHandle onResize={onResize} /> : null}
    </th>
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

/**
 * 완료 체크 — 실제 토글을 받는다(표시 전용이 아니다).
 * 행 클릭(선택)과 겹치지 않도록 클릭을 여기서 멈춘다.
 */
function CompleteBox({
  checked,
  disabled,
  onToggle,
}: {
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      aria-label="완료"
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="h-5 w-5 cursor-pointer accent-[#006546] disabled:cursor-default disabled:opacity-40"
    />
  );
}

const TD_P = `h-10 ${TD_BASE} text-[13px]`;
const TD_C = `${TD_P} text-center`;

/** 구역 번호 → 공정명. 전 구역이 섞여 내려오므로 행마다 어디인지 보여야 한다. */
const ZONE_NAME: Record<number, string> = Object.fromEntries(
  OUTSRC_PAGES.map((p) => [p.procLocSeq, p.procName]),
);

/** 날짜 8자리 → YYYY-MM-DD (빈값은 빈 문자열) */
function fmtYmd(v: string | null | undefined): string {
  const s = (v ?? "").trim();
  if (s.length !== 8) return "";
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

/** 시각 4자리 → HH:MM */
function fmtHm(v: string | null | undefined): string {
  const s = (v ?? "").trim();
  if (s.length < 4) return "";
  return `${s.slice(0, 2)}:${s.slice(2, 4)}`;
}

function fmtDateTime(d: string | null, t: string | null): string {
  const day = fmtYmd(d);
  if (!day) return "";
  const hm = fmtHm(t);
  return hm ? `${day} ${hm}` : day;
}

/** 진행상태 칩 — 색은 ERP 정본 6색 안에서 고른다 */
function statusChip(status: number | null): { label: string; bg: string } | null {
  if (status === null || status === undefined) return null;
  if (status === WORK_STATUS.RUNNING) return { label: t("작업중"), bg: "#BDD7EE" };
  if (status === WORK_STATUS.DONE) return { label: t("작업완료"), bg: "#C6E0B4" };
  if (status === WORK_STATUS.STOPPED) return { label: t("작업중단"), bg: "#FECC4B" };
  if (status === WORK_STATUS.AUTO_END) return { label: t("자동종료"), bg: "#D9D9D9" };
  if (status === WORK_STATUS.IDLE) return { label: t("비가동"), bg: "#D9D9D9" };
  return { label: t(WORK_STATUS_LABEL[status] ?? String(status)), bg: "#D9D9D9" };
}

/**
 * 이 구역의 진행률 — **몇 단이 끝났는지와 그 비율**.
 * 실적 「건수」는 현장 판단에 쓰이지 않는다(현업 확정) — 몇 단까지 갔는지가 기준이다.
 */
function zoneProgress(r: VirtOrderRow): string {
  const total = r.ZoneTotal ?? 0;
  if (total === 0) return "—";
  const done = r.ZoneDoneCnt ?? 0;
  return `${done}/${total} (${Math.round((done / total) * 100)}%)`;
}

/* ---------- 좌: 작업지시 ---------- */

export function OrderGridOutsrc({
  rows,
  selectedSeq,
  onSelect,
  onToggleComplete,
  zones,
  loading,
  busy,
}: {
  rows: VirtOrderRow[];
  selectedSeq: number | null;
  onSelect: (row: VirtOrderRow) => void;
  /** 구역 단위 완료 — 「이 호기의 <구역>공정이 끝났다」 */
  onToggleComplete: (row: VirtOrderRow, procLocSeq: number, done: boolean) => void;
  /**
   * 이 화면이 다루는 구역. 완료 열을 **구역마다** 그린다 —
   * 강호산업은 절단·절단가공 담당이 달라 하나로 묶으면 남의 공정을 대신 완료시킨다.
   */
  zones: readonly { procLocSeq: number; procName: string }[];
  loading: boolean;
  busy: boolean;
}) {
  const { widths, resize } = useColWidths([124, 96, 92, 76]);
  const doneCols = zones.length;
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
              기종
            </Th>
            <Th isLast={lastIdx === 1} onResize={(dx) => resize(1, dx)}>
              호기
            </Th>
            <Th isLast={lastIdx === 2} onResize={(dx) => resize(2, dx)}>
              진행률
            </Th>
            {zones.map((z, i) => (
              <Th key={z.procLocSeq} isLast={i === doneCols - 1}>
                {z.procName} 완료
              </Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const selected = r.VirtOrderSeq === selectedSeq;
            return (
              <tr
                key={r.VirtOrderSeq}
                onClick={() => onSelect(r)}
                className="cursor-pointer"
                style={zonePlanRowStyle(selected)}
              >
                <td className={`${TD_C} font-bold`}>{r.ModelName ?? ""}</td>
                <td className={`${TD_C} font-bold`}>{r.SerialNo ?? ""}</td>
                <td className={TD_C}>{zoneProgress(r)}</td>
                {zones.map((z) => {
                  const zs = r.Zones?.find((x) => x.ProcLocSeq === z.procLocSeq);
                  return (
                    <td key={z.procLocSeq} className={TD_C}>
                      <CompleteBox
                        checked={zs?.Done === 1}
                        // 그 구역에 저장된 실적이 하나도 없으면 세울 대상이 없다
                        disabled={busy || (zs?.WithWork ?? 0) === 0}
                        onToggle={() =>
                          onToggleComplete(r, z.procLocSeq, zs?.Done !== 1)
                        }
                      />
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <EmptyRow colSpan={3 + doneCols} text={t("작업지시 없음 — 사내 관리자가 발행하면 나타납니다")} />
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- 우: 공정 ---------- */

export function ProcGridOutsrc({
  rows,
  selectedSerl,
  onSelect,
  ownZone,
  loading,
}: {
  rows: VirtProcRow[];
  selectedSerl: number | null;
  onSelect: (row: VirtProcRow) => void;
  /** 이 화면의 기본 구역 — 다른 구역 행은 구역명을 굵게 보여 구분한다 */
  ownZone: number;
  loading: boolean;
}) {
  const { widths, resize } = useColWidths([72, 84, 150, 92, 116, 116, 60]);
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
              진행상태
            </Th>
            <Th isLast={lastIdx === 1} onResize={(dx) => resize(1, dx)}>
              {t("작업구역")}
            </Th>
            <Th isLast={lastIdx === 2} onResize={(dx) => resize(2, dx)}>
              공정
            </Th>
            <Th isLast={lastIdx === 3} onResize={(dx) => resize(3, dx)}>
              수순
            </Th>
            <Th isLast={lastIdx === 4} onResize={(dx) => resize(4, dx)}>
              {t("최초시작일자")}
            </Th>
            <Th isLast={lastIdx === 5} onResize={(dx) => resize(5, dx)}>
              {t("최종종료일자")}
            </Th>
            <Th isLast>투입</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const selected = r.VirtProcSerl === selectedSerl;
            const chip = statusChip(r.WorkStatus);
            const other = r.ProcLocSeq !== ownZone;
            return (
              <tr
                key={r.VirtProcSerl}
                onClick={() => onSelect(r)}
                className="cursor-pointer"
                style={procRowStyle(selected)}
              >
                <td className={TD_C}>
                  {chip ? (
                    <span className={CHIP_BASE} style={chipStyle(chip.bg)}>
                      {chip.label}
                    </span>
                  ) : null}
                </td>
                <td className={`${TD_C} ${other ? "font-bold" : ""}`}>
                  {ZONE_NAME[r.ProcLocSeq] ?? r.ProcLocSeq}
                </td>
                <td className={`${TD_P} text-left font-bold`}>{r.ProcName}</td>
                <td className={TD_C}>{r.TemplatProcNo}</td>
                <td className={TD_C}>
                  {fmtDateTime(r.WorkingSTDate, r.WorkingSTTime)}
                </td>
                <td className={TD_C}>
                  {fmtDateTime(r.WorkingENDDate, r.WorkingENDTime)}
                </td>
                <td className={TD_C}>{r.ToTWorkerCNT ?? ""}</td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <EmptyRow colSpan={7} text={t("공정 없음 — 작업지시를 선택하세요")} />
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

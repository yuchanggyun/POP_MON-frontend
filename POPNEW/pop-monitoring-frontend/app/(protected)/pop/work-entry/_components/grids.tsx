// app/(protected)/pop/work-entry/_components/grids.tsx
// 원화면 그리드 4종 재현: SS1(작업구역) SS6(생산계획) SS3(공정) SS2(작업자선택) SS5(투입작업자)

"use client";

import type {
  ZoneRow,
  PlanRow,
  ProcRow,
  WorkerPairRow,
  ProcWorkerRow,
} from "../_lib/types";
import { SELECT_PROC_BG, procRowStyle } from "../_line/lineTheme";
import { ERP_COLORS, planRowColor } from "../_lib/colors";
import { resolvePlanStatus, procStatusColorLine } from "../_lib/planStatus";
import { formatYmd, formatQty } from "../_lib/constants";
import { useT } from "../_lib/terms";

const HEADER_CLS =
  "sticky top-0 z-10 border border-[#78838f] bg-[#eef2f5] px-1 py-1 text-center text-[12px] font-bold text-[#18202b]";
const ROWNUM_CLS =
  "border border-[#78838f] bg-[#eef2f5] px-1 text-center text-[11px] text-[#5c6675]";

function cellStyle(bg: string, fg = "#000000") {
  return { backgroundColor: bg, color: fg };
}

// 결함2 재판정(../_lib/planStatus.ts) — 통합 페이지(PlanGrid/ProcGrid)도 라인 전용 페이지와
// 같은 규칙을 쓴다(2026-09-06 사용자 지시). 이 파일의 모든 상태색 매핑(_lib/colors.ts 실측)에서
// 흰 글자가 필요한 배경은 error(빨강) 하나뿐이고 나머지는 전부 검정 글자다 — 그 불변식을 그대로
// 재사용해 재판정된 배경색에도 같은 규칙으로 글자색을 맞춘다.
function statusTextColor(bg: string): string {
  return bg === ERP_COLORS.error ? "#FFFFFF" : "#000000";
}

/**
 * SS6(생산계획) 상태 라벨·색 — WorkStatusName이 '공정이상'인데 HasProcError!==1이면
 * 실제로는 정상적인 '중단'이므로 라벨·색을 재판정한다(resolvePlanStatus, 결함2).
 * 라벨이 없는 경우(빈 값)는 기존과 동일하게 cellDefault 배경을 쓴다.
 */
function planStatusDisplay(
  workStatusName: string | null | undefined,
  hasProcError: 0 | 1 | null | undefined,
): { label: string; bg: string; fg: string } {
  const resolved = resolvePlanStatus(workStatusName, hasProcError);
  const label = resolved?.label ?? workStatusName ?? "";
  const bg = resolved?.bg ?? planRowColor(workStatusName).bg;
  return { label, bg, fg: statusTextColor(bg) };
}

/**
 * SS3(공정) 상태 색 — evdm_SPDPOPDailyWorkProcQuery_AT가 이미 행 단위로 '중단'/'공정이상'을
 * 구분해 주므로 라벨은 그대로 두고(재판정 불필요) 색만 procStatusColorLine 규칙
 * (중단→notStarted, 공정이상→error, 그 외는 기존 매핑)으로 맞춘다(결함2).
 */
function procStatusDisplay(
  workStatus: number | null | undefined,
  workStatusName: string | null | undefined,
): { bg: string; fg: string } {
  const { bg } = procStatusColorLine(workStatus, workStatusName);
  return { bg, fg: statusTextColor(bg) };
}

/** SS1 작업장(구역) */
export function ZoneGrid({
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
  const t = useT();
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={HEADER_CLS} style={{ width: 34 }} />
            <th className={HEADER_CLS}>{t("작업구역")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const selected = r.ProcLocSeq === selectedSeq;
            const bg = selected ? ERP_COLORS.selected : ERP_COLORS.cellDefault;
            return (
              <tr
                key={r.ProcLocSeq}
                onClick={() => onSelect(r)}
                className="cursor-pointer"
              >
                <td className={ROWNUM_CLS}>{i + 1}</td>
                <td
                  className="border border-[#78838f] px-2 py-3 text-[15px] font-bold leading-tight"
                  style={cellStyle(bg)}
                >
                  {r.ProcLocName}
                </td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={2} className="px-2 py-4 text-center text-[12px] text-[#5c6675]">
                {t("작업구역 없음")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/** SS6 생산계획 목록 — 원화면 cmbSet Lua: AT=제품명/품번·수량, 일반=기종/호기(수량 숨김) */
export function PlanGrid({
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
  const t = useT();
  const colSpanAll = atMode ? 7 : 5;
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse whitespace-nowrap">
        <thead>
          <tr>
            <th className={HEADER_CLS} style={{ width: 34 }} />
            <th className={HEADER_CLS} style={{ minWidth: 128 }}>{t("생산계획번호")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 86 }}>{t(atMode ? "제품명" : "기종")}</th>
            {atMode ? (
              <>
                <th className={HEADER_CLS} style={{ minWidth: 100 }}>{t("제품품번")}</th>
                <th className={HEADER_CLS} style={{ minWidth: 52 }}>{t("계획")}<br />{t("수량")}</th>
                <th className={HEADER_CLS} style={{ minWidth: 60 }}>{t("실적수량")}<br />(최소)</th>
              </>
            ) : (
              <th className={HEADER_CLS} style={{ minWidth: 80 }}>{t("호기")}</th>
            )}
            <th className={HEADER_CLS} style={{ minWidth: 74 }}>{t("진행상태")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const selected = r.ProdPlanSeq === selectedSeq;
            // 결함2 — 라벨·색은 항상 재판정 결과를 쓰고(선택 여부와 무관하게 실제 상태를
            // 그대로 보여준다), 선택 시에만 배경·글자색을 선택색으로 덮어쓴다.
            const status = planStatusDisplay(r.WorkStatusName, r.HasProcError);
            const { bg, fg } = selected
              ? { bg: ERP_COLORS.selected, fg: "#000000" }
              : status;
            const tdBase =
              "border border-[#78838f] px-1.5 py-2.5 text-center align-middle";
            return (
              <tr key={r.ProdPlanSeq} onClick={() => onSelect(r)} className="cursor-pointer">
                <td className={ROWNUM_CLS}>{i + 1}</td>
                <td className={`${tdBase} text-[14px] font-bold`} style={cellStyle(bg, fg)}>
                  {r.ProdPlanNo}
                </td>
                <td className={`${tdBase} text-[14px] font-bold`} style={cellStyle(bg, fg)}>
                  {r.ModelName ?? ""}
                </td>
                {atMode ? (
                  <>
                    <td className={`${tdBase} text-[12px]`} style={cellStyle(bg, fg)}>
                      {r.ItemNo ?? ""}
                    </td>
                    <td className={`${tdBase} text-[14px] font-bold`} style={cellStyle(bg, fg)}>
                      {formatQty(r.PlannedQty)}
                    </td>
                    <td className={`${tdBase} text-[14px] font-bold`} style={cellStyle(bg, fg)}>
                      {formatQty(r.ActualQty)}
                    </td>
                  </>
                ) : (
                  <td className={`${tdBase} text-[14px] font-bold`} style={cellStyle(bg, fg)}>
                    {r.SerialNo ?? ""}
                  </td>
                )}
                <td className={`${tdBase} text-[13px] font-bold`} style={cellStyle(bg, fg)}>
                  {status.label}
                </td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={colSpanAll} className="px-2 py-4 text-center text-[12px] text-[#5c6675]">
                {t("생산계획 없음 — 작업구역을 선택하세요")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/** SS3 공정 목록 */
export function ProcGrid({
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
  const t = useT();
  const procKey = (r: ProcRow) => `${r.ProcTypeSeq}-${r.ProcSeq}`;
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse whitespace-nowrap">
        <thead>
          <tr>
            <th className={HEADER_CLS} style={{ width: 34 }} />
            <th className={HEADER_CLS} style={{ minWidth: 76 }}>{t("진행상태")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 44 }}>{t("공정")}<br />{t("이상")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 150 }}>{t("공정흐름")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 180 }}>{t("공정")}</th>
            {atMode ? (
              <>
                <th className={HEADER_CLS} style={{ minWidth: 48 }}>{t("계획")}<br />{t("수량")}</th>
                <th className={HEADER_CLS} style={{ minWidth: 56 }}>{t("실적")}<br />{t("수량")}</th>
                <th className={HEADER_CLS} style={{ minWidth: 48 }}>{t("완성")}<br />{t("수량")}</th>
              </>
            ) : null}
            <th className={HEADER_CLS} style={{ minWidth: 84 }}>{t("계획시작일자")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 84 }}>{t("최초시작일자")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 84 }}>{t("최종종료일자")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 64 }}>{t("총작업")}<br />{t("시간")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const key = procKey(r);
            const selected = key === selectedKey;
            const hasError = (r.ProcErrorYN ?? "") !== "";
            // 결함2 — SP가 이미 행 단위로 '중단'/'공정이상'을 구분해 주므로 라벨은 그대로
            // 두고 색만 재판정한다(procStatusDisplay).
            const status = procStatusDisplay(r.WorkStatus, r.WorkStatusName);
            // 선택 행: WorkStatusName·ActualQty 셀 제외 #FDC2A7 (Lua SS3Click)
            // 선택 배경은 ERP 원본색(#FDC2A7)을 쓰지 않는다 — 흰/옅은 배경 대비 1.41 로
            // 비텍스트 3:1 에 크게 미달해 선택 행이 식별되지 않는다(KSDS R4 Critical C-1).
            // 색조를 유지한 옅은 톤을 셀 배경으로 두고, 식별은 행 왼쪽 인셋 바가 맡는다.
            const rowBg = selected ? SELECT_PROC_BG : ERP_COLORS.cellDefault;
            const errFg = hasError ? ERP_COLORS.error : "#000000";
            const tdBase = "border border-[#78838f] px-1.5 py-2 text-center align-middle";
            const qtyValue =
              actualQtyOverride[key] ?? (r.ActualQty != null ? String(r.ActualQty) : "0");
            return (
              <tr key={key} onClick={() => onSelect(r)} className="cursor-pointer" style={procRowStyle(selected)}>
                <td className={ROWNUM_CLS}>{i + 1}</td>
                <td
                  className={`${tdBase} text-[13px] font-bold`}
                  style={cellStyle(status.bg, status.fg)}
                >
                  {r.WorkStatusName ?? ""}
                </td>
                <td
                  className={`${tdBase} text-[20px] font-bold leading-none`}
                  style={cellStyle(rowBg, ERP_COLORS.error)}
                >
                  {r.ProcErrorYN ?? ""}
                </td>
                <td
                  className={`${tdBase} text-[13px] font-bold`}
                  style={cellStyle(rowBg, errFg)}
                >
                  {r.ProcTypeName ?? ""}
                </td>
                <td
                  className={`${tdBase} text-left text-[13px] font-bold`}
                  style={cellStyle(rowBg, errFg)}
                >
                  {r.ProcName ?? ""}
                </td>
                {atMode ? (
                  <>
                    <td className={`${tdBase} text-[13px]`} style={cellStyle(rowBg, errFg)}>
                      {formatQty(r.PlannedQty)}
                    </td>
                    <td
                      className={`${tdBase} p-0`}
                      style={cellStyle("#FFFFFF", errFg)}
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
                    <td className={`${tdBase} text-[13px]`} style={cellStyle(rowBg, errFg)}>
                      {formatQty(r.CompletedQty)}
                    </td>
                  </>
                ) : null}
                <td className={`${tdBase} text-[11px]`} style={cellStyle(rowBg, errFg)}>
                  {formatYmd(r.StartDate)}
                </td>
                <td className={`${tdBase} text-[11px]`} style={cellStyle(rowBg, errFg)}>
                  {formatYmd(r.WorkingSTDate)}
                </td>
                <td className={`${tdBase} text-[11px]`} style={cellStyle(rowBg, errFg)}>
                  {formatYmd(r.WorkingENDDate)}
                </td>
                <td
                  className={`${tdBase} text-[13px] font-bold`}
                  style={cellStyle(rowBg, errFg)}
                >
                  {r.TotalWorkingHour ?? ""}
                </td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={atMode ? 12 : 9} className="px-2 py-4 text-center text-[12px] text-[#5c6675]">
                {t("공정 없음 — 생산계획을 선택하세요")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/** SS2 작업자 선택 (2단 배치 + 좌/우 체크) */
export function WorkerSelectGrid({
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
  const t = useT();
  const cell = (empSeq: number | null | undefined, name: string | null | undefined) => {
    if (empSeq == null || !name)
      return (
        <>
          <td className="border border-[#78838f]" style={cellStyle(ERP_COLORS.cellDefault)} />
          <td className="border border-[#78838f]" style={cellStyle(ERP_COLORS.cellDefault)} />
        </>
      );
    const isSel = selected.has(String(empSeq));
    const bg = isSel ? ERP_COLORS.selected : ERP_COLORS.cellDefault;
    return (
      <>
        <td
          className="w-[26px] border border-[#78838f] text-center"
          style={cellStyle(bg)}
          onClick={() => onToggle(empSeq)}
        >
          <input type="checkbox" readOnly checked={isSel} className="pointer-events-none align-middle" />
        </td>
        <td
          className="cursor-pointer border border-[#78838f] px-1.5 py-2.5 text-center text-[15px] font-bold"
          style={cellStyle(bg)}
          onClick={() => onToggle(empSeq)}
        >
          {name}
        </td>
      </>
    );
  };

  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={HEADER_CLS} style={{ width: 30 }} />
            <th className={HEADER_CLS} style={{ width: 26 }} />
            <th className={HEADER_CLS}>{t("작업자")}</th>
            <th className={HEADER_CLS} style={{ width: 26 }} />
            <th className={HEADER_CLS}>{t("작업자")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.LeftEmpSeq}-${r.RightEmpSeq}-${i}`}>
              <td className={ROWNUM_CLS}>{i + 1}</td>
              {cell(r.LeftEmpSeq, r.LeftEmpName)}
              {cell(r.RightEmpSeq, r.RightEmpName)}
            </tr>
          ))}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-2 py-4 text-center text-[12px] text-[#5c6675]">
                {t("작업자 없음")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

/** SS5 투입 작업자 (더블클릭 = 시간수정 팝업, 원화면 SS5 DblClick) */
export function ProcWorkerGrid({
  rows,
  selected,
  onToggle,
  onRowDoubleClick,
  loading,
}: {
  rows: ProcWorkerRow[];
  selected: Set<string>; // "workSeq-workSerl-empSerl"
  onToggle: (key: string) => void;
  onRowDoubleClick?: (row: ProcWorkerRow) => void;
  loading: boolean;
}) {
  const t = useT();
  const rowKey = (r: ProcWorkerRow) => `${r.WorkSeq}-${r.WorkSerl}-${r.EmpSerl}`;
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse whitespace-nowrap">
        <thead>
          <tr>
            <th className={HEADER_CLS} style={{ width: 30 }} />
            <th className={HEADER_CLS} style={{ width: 26 }} />
            <th className={HEADER_CLS} style={{ minWidth: 72 }}>{t("작업자")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 84 }}>{t("작업일자")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 48 }}>{t("시작")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 48 }}>{t("종료")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 42 }}>{t("공정")}<br />{t("이상")}</th>
            <th className={HEADER_CLS} style={{ minWidth: 48 }}>{t("실적")}<br />{t("수량")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const key = rowKey(r);
            const isSel = selected.has(key);
            const hasError = (r.ProcErrorState ?? "") !== "";
            const bg = isSel ? ERP_COLORS.selected : ERP_COLORS.cellDefault;
            // Lua: 공정이상 행 전체 글자 빨강 (-647854), 그 외 검정
            const fg = hasError ? ERP_COLORS.error : "#000000";
            const tdBase =
              "cursor-pointer border border-[#78838f] px-1 py-2 text-center text-[13px] font-bold";
            return (
              <tr
                key={key}
                onClick={() => onToggle(key)}
                onDoubleClick={() => onRowDoubleClick?.(r)}
              >
                <td className={ROWNUM_CLS}>{i + 1}</td>
                <td className="border border-[#78838f] text-center" style={cellStyle(bg)}>
                  <input type="checkbox" readOnly checked={isSel} className="pointer-events-none align-middle" />
                </td>
                <td className={tdBase} style={cellStyle(bg, fg)}>{r.EmpName ?? ""}</td>
                <td className={tdBase} style={cellStyle(bg, fg)}>{formatYmd(r.WorkingDate)}</td>
                <td className={tdBase} style={cellStyle(bg, fg)}>{r.WorkingHourFr ?? ""}</td>
                <td className={tdBase} style={cellStyle(bg, fg)}>{r.WorkingHourTo ?? ""}</td>
                <td className={tdBase} style={cellStyle(bg, ERP_COLORS.error)}>
                  {r.ProcErrorState ?? ""}
                </td>
                <td className={tdBase} style={cellStyle(bg, fg)}>{formatQty(r.ActualQty)}</td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-2 py-4 text-center text-[12px] text-[#5c6675]">
                {t("투입 작업자 없음")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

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
import { ERP_COLORS, planRowColor, procStatusCellColor } from "../_lib/colors";
import { formatYmd, formatQty } from "../_lib/constants";
import { useT } from "../_lib/terms";

const HEADER_CLS =
  "sticky top-0 z-10 border border-[#aab4c0] bg-[#dce7f3] px-1 py-1 text-center text-[12px] font-bold text-[#1b2430]";
const ROWNUM_CLS =
  "border border-[#c3c9d1] bg-[#eef0f3] px-1 text-center text-[11px] text-[#5b6470]";

function cellStyle(bg: string, fg = "#000000") {
  return { backgroundColor: bg, color: fg };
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
                  className="border border-[#c3c9d1] px-2 py-3 text-[15px] font-bold leading-tight"
                  style={cellStyle(bg)}
                >
                  {r.ProcLocName}
                </td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={2} className="px-2 py-4 text-center text-[12px] text-[#8a93a0]">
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
            const { bg, fg } = selected
              ? { bg: ERP_COLORS.selected, fg: "#000000" }
              : planRowColor(r.WorkStatusName);
            const tdBase =
              "border border-[#c3c9d1] px-1.5 py-2.5 text-center align-middle";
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
                  {r.WorkStatusName ?? ""}
                </td>
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td colSpan={colSpanAll} className="px-2 py-4 text-center text-[12px] text-[#8a93a0]">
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
            const status = procStatusCellColor(r.WorkStatus, r.WorkStatusName);
            // 선택 행: WorkStatusName·ActualQty 셀 제외 #FDC2A7 (Lua SS3Click)
            const rowBg = selected ? ERP_COLORS.selectedProc : ERP_COLORS.cellDefault;
            const errFg = hasError ? ERP_COLORS.error : "#000000";
            const tdBase = "border border-[#c3c9d1] px-1.5 py-2 text-center align-middle";
            const qtyValue =
              actualQtyOverride[key] ?? (r.ActualQty != null ? String(r.ActualQty) : "0");
            return (
              <tr key={key} onClick={() => onSelect(r)} className="cursor-pointer">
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
              <td colSpan={atMode ? 12 : 9} className="px-2 py-4 text-center text-[12px] text-[#8a93a0]">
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
          <td className="border border-[#c3c9d1]" style={cellStyle(ERP_COLORS.cellDefault)} />
          <td className="border border-[#c3c9d1]" style={cellStyle(ERP_COLORS.cellDefault)} />
        </>
      );
    const isSel = selected.has(String(empSeq));
    const bg = isSel ? ERP_COLORS.selected : ERP_COLORS.cellDefault;
    return (
      <>
        <td
          className="w-[26px] border border-[#c3c9d1] text-center"
          style={cellStyle(bg)}
          onClick={() => onToggle(empSeq)}
        >
          <input type="checkbox" readOnly checked={isSel} className="pointer-events-none align-middle" />
        </td>
        <td
          className="cursor-pointer border border-[#c3c9d1] px-1.5 py-2.5 text-center text-[15px] font-bold"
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
              <td colSpan={5} className="px-2 py-4 text-center text-[12px] text-[#8a93a0]">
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
              "cursor-pointer border border-[#c3c9d1] px-1 py-2 text-center text-[13px] font-bold";
            return (
              <tr
                key={key}
                onClick={() => onToggle(key)}
                onDoubleClick={() => onRowDoubleClick?.(r)}
              >
                <td className={ROWNUM_CLS}>{i + 1}</td>
                <td className="border border-[#c3c9d1] text-center" style={cellStyle(bg)}>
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
              <td colSpan={8} className="px-2 py-4 text-center text-[12px] text-[#8a93a0]">
                {t("투입 작업자 없음")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

"use client";
// app/(protected)/svc/reception/_components/ReceptionEditableGrid.tsx
// 서비스접수(2000040) 하단 입력 그리드 공용 — R4. **UI + 로컬 상태만**(저장 미연결).
//
// ⚠ 저장 배선은 R5로 이월된다(브리프). 이 그리드는 행 추가/삭제/셀편집까지만 담당하고
//   저장 DataBlock/SP 계약은 운영 실측으로 확정되기 전까지 연결하지 않는다(추측 배선 금지).
//   → 출고요청부품·딜러요청부품 두 편집 탭이 재사용한다(컬럼 정의만 다름).
//
// 원칙:
//   - 불변 업데이트(coding-style): 셀/행 변경 시 항상 새 배열/객체를 만든다(원본 mutate 금지).
//   - 행 식별키는 내부 `_rid`(표시 안 함). 상위는 rows/onChange 로 controlled.
//   - 커스텀 셀(예: CODEHELP)은 renderCell 로 주입 — 미지정 셀은 컬럼 type 별 기본 입력.
import { useCallback } from "react";

/** 모든 그리드 행의 내부 식별키(표시 안 함). 실제 데이터 컬럼은 R 로 확장한다. */
export interface GridRowBase {
  _rid: string;
}

export interface GridColumn<R extends GridRowBase> {
  /** 데이터 필드명(행 객체의 key) */
  key: Exclude<keyof R & string, "_rid">;
  /** 헤더 표기 */
  label: string;
  /** 입력 종류(기본 text). number 는 우측정렬·숫자입력, date 는 날짜입력 */
  type?: "text" | "number" | "date";
  /** 셀 너비(px). 미지정 시 auto */
  width?: number;
  /** 읽기전용 셀(계산/자동채움 컬럼) */
  readOnly?: boolean;
  /** 입력 max 글자수(운영 컬럼 실측이 있을 때만 지정) */
  maxLength?: number;
}

interface Props<R extends GridRowBase> {
  columns: GridColumn<R>[];
  rows: R[];
  onChange: (rows: R[]) => void;
  /** 빈 행 생성기(_rid 는 여기서 부여하지 않는다 — 그리드가 채운다) */
  makeEmptyRow: () => Omit<R, "_rid">;
  ariaLabel: string;
  /**
   * 커스텀 셀 렌더러(선택). 반환값이 undefined 면 기본 입력으로 폴백.
   * update(value) 로 해당 셀 값을 불변 갱신한다.
   */
  renderCell?: (
    row: R,
    col: GridColumn<R>,
    update: (value: unknown) => void,
  ) => React.ReactNode | undefined;
}

const LABEL_CLS = "text-[11px] font-bold text-[#5b6b7c]";
const CELL_INPUT_CLS =
  "h-[28px] w-full min-w-[64px] rounded-[3px] border border-[#c3cedb] bg-white px-1.5 text-[12px] text-[#1c2b3a] outline-none focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15";
const RO_CELL_CLS =
  "h-[28px] w-full min-w-[64px] rounded-[3px] border border-[#e1e7ee] bg-[#f5f7fa] px-1.5 text-[12px] text-[#5b6b7c]";

let ridCounter = 0;
function newRid(): string {
  // 행 추가는 클라이언트 상호작용에서만 발생(초기 rows 는 비어 있음) → 하이드레이션 안전.
  ridCounter += 1;
  return `r${Date.now().toString(36)}-${ridCounter}`;
}

export default function ReceptionEditableGrid<R extends GridRowBase>({
  columns,
  rows,
  onChange,
  makeEmptyRow,
  ariaLabel,
  renderCell,
}: Props<R>) {
  const addRow = useCallback(() => {
    const base = makeEmptyRow();
    const row = { ...base, _rid: newRid() } as R;
    onChange([...rows, row]);
  }, [makeEmptyRow, onChange, rows]);

  const deleteRow = useCallback(
    (rid: string) => {
      onChange(rows.filter((r) => r._rid !== rid));
    },
    [onChange, rows],
  );

  const setCell = useCallback(
    (rid: string, key: string, value: unknown) => {
      onChange(rows.map((r) => (r._rid === rid ? { ...r, [key]: value } : r)));
    },
    [onChange, rows],
  );

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={addRow}
          className="h-[26px] rounded-[3px] border border-[#c3cedb] bg-[#eef3f8] px-2.5 text-[12px] font-bold text-[#1e5fb4] hover:bg-[#e2ebf4]"
        >
          + 행 추가
        </button>
        <span className="text-[11px] text-[#9aa6b2]">{rows.length}건</span>
      </div>

      <div className="overflow-x-auto rounded-[3px] border border-[#d8e0e9]">
        <table className="w-full border-collapse" aria-label={ariaLabel}>
          <thead>
            <tr className="bg-[#f5f7fa]">
              <th className="w-10 border-b border-[#e1e7ee] px-1 py-1.5 text-center text-[11px] font-bold text-[#5b6b7c]">
                #
              </th>
              {columns.map((c) => (
                <th
                  key={c.key}
                  className="border-b border-[#e1e7ee] px-1.5 py-1.5 text-left"
                  style={c.width ? { width: c.width } : undefined}
                >
                  <span className={LABEL_CLS}>{c.label}</span>
                </th>
              ))}
              <th className="w-12 border-b border-[#e1e7ee] px-1 py-1.5 text-center text-[11px] font-bold text-[#5b6b7c]">
                삭제
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 2}
                  className="px-2 py-6 text-center text-[12px] text-[#9aa6b2]"
                >
                  행이 없습니다 — [+ 행 추가]로 입력하세요
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr key={row._rid} className="odd:bg-white even:bg-[#fafbfc]">
                  <td className="px-1 py-1 text-center text-[11px] tabular-nums text-[#9aa6b2]">
                    {i + 1}
                  </td>
                  {columns.map((c) => {
                    const update = (value: unknown) => setCell(row._rid, c.key, value);
                    const custom = renderCell?.(row, c, update);
                    return (
                      <td key={c.key} className="px-1 py-1">
                        {custom !== undefined ? (
                          custom
                        ) : c.readOnly ? (
                          <input
                            className={RO_CELL_CLS}
                            value={String(row[c.key] ?? "")}
                            readOnly
                            tabIndex={-1}
                          />
                        ) : (
                          <input
                            className={CELL_INPUT_CLS}
                            type={
                              c.type === "number"
                                ? "number"
                                : c.type === "date"
                                  ? "date"
                                  : "text"
                            }
                            maxLength={c.maxLength}
                            style={c.type === "number" ? { textAlign: "right" } : undefined}
                            value={String(row[c.key] ?? "")}
                            onChange={(e) => update(e.target.value)}
                          />
                        )}
                      </td>
                    );
                  })}
                  <td className="px-1 py-1 text-center">
                    <button
                      type="button"
                      onClick={() => deleteRow(row._rid)}
                      aria-label="행 삭제"
                      title="행 삭제"
                      className="rounded-[3px] border border-[#e6b3b3] px-1.5 py-0.5 text-[11px] text-[#b4453e] hover:bg-[#fbeeee]"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

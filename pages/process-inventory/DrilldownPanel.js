// 셀 드릴다운 패널 — (기종·부품·공정) 클릭 시 소스 분기.
//  - 가공(256): 생산계획번호 단위 WO 추적(지시/실적/입고/진행대기).
//  - 열처리(257)·연삭(258): 외주창고 실재고 품목 행(품번/품명/규격/수량/창고).
// GET /api/process-inventory/trace 결과를 우측 슬라이드 패널에 표시.
import React from "react";
import styles from "./ProcessInventory.module.css";
import { LoaderIcon, AlertIcon, CloseIcon } from "./icons";

const fmtNum = (n) => Number(n || 0).toLocaleString("ko-KR");

const fmtDate = (v) => {
    const s = String(v ?? "").trim();
    if (s.length !== 8) return s || "-";
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
};

// 가공(256): WO 추적 테이블 + 통계.
function WorkOrderView({ rows }) {
    const totalOrder = rows.reduce((s, r) => s + Number(r.orderQty || 0), 0);
    const totalGoodIn = rows.reduce((s, r) => s + Number(r.goodInQty || 0), 0);
    const totalPending = rows.reduce(
        (s, r) => s + Math.max(0, Number(r.orderQty || 0) - Number(r.goodInQty || 0)),
        0
    );

    return (
        <>
            <div className={styles.panelStat}>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>건수</span>
                    <span className={styles.panelStatValue}>{fmtNum(rows.length)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>지시 합계</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalOrder)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>입고 합계</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalGoodIn)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>진행대기 합계</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalPending)}</span>
                </div>
            </div>

            <table className={styles.traceTable}>
                <thead>
                    <tr>
                        <th className={styles.thLeft}>생산계획번호</th>
                        <th className={styles.thLeft}>품번</th>
                        <th className={styles.thLeft}>외주처</th>
                        <th>지시</th>
                        <th>실적</th>
                        <th>입고</th>
                        <th>진행대기</th>
                        <th className={styles.thLeft}>작업일</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r, i) => {
                        const pending = Math.max(0, Number(r.orderQty || 0) - Number(r.goodInQty || 0));
                        return (
                            <tr key={`${r.prodPlanNo}-${r.itemNo}-${i}`}>
                                <td className={styles.tdLeft}>{r.prodPlanNo || "-"}</td>
                                <td className={styles.tdLeft}>{r.itemNo || "-"}</td>
                                <td className={styles.tdLeft}>{r.workCenterName || "-"}</td>
                                <td className={styles.traceNum}>{fmtNum(r.orderQty)}</td>
                                <td className={styles.traceNum}>{fmtNum(r.okQty)}</td>
                                <td className={styles.traceNum}>{fmtNum(r.goodInQty)}</td>
                                <td className={styles.traceNum}>{fmtNum(pending)}</td>
                                <td className={styles.tdLeft}>{fmtDate(r.workDate)}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </>
    );
}

// 열처리(257)·연삭(258): 외주창고 실재고 품목 테이블 + 통계.
function WarehouseView({ rows }) {
    const totalQty = rows.reduce((s, r) => s + Number(r.qty || 0), 0);

    return (
        <>
            <div className={styles.panelStat}>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>품목수</span>
                    <span className={styles.panelStatValue}>{fmtNum(rows.length)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>진행대기 합계</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalQty)}</span>
                </div>
            </div>

            <table className={styles.traceTable}>
                <thead>
                    <tr>
                        <th className={styles.thLeft}>품번</th>
                        <th className={styles.thLeft}>품명</th>
                        <th className={styles.thLeft}>규격</th>
                        <th>수량</th>
                        <th className={styles.thLeft}>창고</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r, i) => (
                        <tr key={`${r.itemNo}-${i}`}>
                            <td className={styles.tdLeft}>{r.itemNo || "-"}</td>
                            <td className={styles.tdLeft}>{r.itemName || "-"}</td>
                            <td className={styles.tdLeft}>{r.spec || "-"}</td>
                            <td className={styles.traceNum}>{fmtNum(r.qty)}</td>
                            <td className={styles.tdLeft}>{r.whName || "-"}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </>
    );
}

/**
 * @param {{
 *   target: {model:string, part:string, proc:number, procName:string}|null,
 *   loading: boolean, error: string|null, rows: Array,
 *   onClose: () => void,
 * }} props
 */
export default function DrilldownPanel({ target, loading, error, rows, onClose }) {
    if (!target) return null;

    // 창고재고 소스(열처리/연삭/완성) vs WO 소스(가공). row.kind가 우선, 없으면 proc로 판별.
    const isWarehouse =
        rows.length > 0 ? rows[0].kind === "warehouse" : String(target.proc) !== "256";
    // 완성재고는 자사 제품자재창고, 열처리/연삭은 외주창고.
    const isCompleted = String(target.proc) === "완성";

    const titleText = isCompleted
        ? "제품자재창고 완성재고 추적"
        : isWarehouse
            ? "외주창고 재고 추적"
            : "생산계획 추적";

    return (
        <div className={styles.overlay} onMouseDown={onClose}>
            <div className={styles.panel} onMouseDown={(e) => e.stopPropagation()}>
                <div className={styles.panelHeader}>
                    <div>
                        <h2 className={styles.panelTitle}>{titleText}</h2>
                        <div className={styles.panelSubtitle}>
                            <span className={styles.panelChip}>{target.model}</span>
                            <span className={styles.panelChip}>{target.part}</span>
                            <span className={styles.panelChip}>{target.procName}</span>
                        </div>
                    </div>
                    <button className={styles.closeBtn} onClick={onClose} aria-label="닫기">
                        <CloseIcon />
                    </button>
                </div>

                <div className={styles.panelBody}>
                    {loading ? (
                        <div className={styles.panelLoading}>
                            <LoaderIcon className={styles.spinner} />
                            <p>추적 데이터를 불러오는 중...</p>
                        </div>
                    ) : error ? (
                        <div className={styles.panelError}>오류: {error}</div>
                    ) : rows.length === 0 ? (
                        <div className={styles.panelEmpty}>
                            <AlertIcon />
                            <p>{isCompleted ? "제품자재창고 완성재고 품목이 없습니다." : isWarehouse ? "외주창고 재고 품목이 없습니다." : "추적된 생산계획이 없습니다."}</p>
                        </div>
                    ) : isWarehouse ? (
                        <WarehouseView rows={rows} />
                    ) : (
                        <WorkOrderView rows={rows} />
                    )}
                </div>
            </div>
        </div>
    );
}

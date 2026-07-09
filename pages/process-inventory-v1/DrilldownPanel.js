// 셀 드릴다운 패널 — (기종·연삭품번·공정) 클릭 시 소스 분기.
//  - 가공(256)·열처리(257)·연삭(258): 생산계획번호 단위 추적(외주처/이전공정입고/이공정입고/진행대기).
//       셀 값 = Σ(드릴다운 진행대기) — 정확히 일치(2026-07-01 재설계).
//  - 완성(완성재고): 자사 제품자재창고 실재고 품목 행(품번/품명/규격/수량/창고).
// GET /api/process-inventory/trace 결과를 우측 슬라이드 패널에 표시.
import React from "react";
import styles from "./ProcessInventory.module.css";
import { LoaderIcon, AlertIcon, CloseIcon } from "./icons";

const fmtNum = (n) => Number(n || 0).toLocaleString("ko-KR");

// 가공/열처리/연삭: 생산계획번호 단위 진행대기 추적 테이블 + 통계.
//   진행대기 = per-PlanNo floored (가공=지시256-입고256, 열처리=입고256-입고257, 연삭=입고257-입고258).
//   컬럼: 생산계획번호, 이전공정품번(+실물 = 그 품번의 외주창고 실재고 — 열처리/연삭 행만),
//         공정품번(그 공정 산출품목 — 가공=XP-AB 가공품/열처리=열처리품/연삭=연삭품번),
//         외주처, 이전공정입고, 이공정입고, 진행대기, 외주단가, 단독금액, 누적금액.
//   실물0 배지: 이전공정품번 실재고 0 + 진행대기>0 = 이 공정 실적(입고) 미기록 후보 (MISUNG_BRIDGE B1).
//   누적금액: 전 단계(가공~이 공정) 단가가 모두 있는 행만 산정 — 미비 행은 "미가격"(0원 합산 없음).
function PlanView({ rows }) {
    const prevLabel = rows.length > 0 && rows[0].prevLabel ? rows[0].prevLabel : "이전공정입고";
    const thisLabel = rows.length > 0 && rows[0].thisLabel ? rows[0].thisLabel : "이공정입고";
    // [2026-07-03] 이전 공정품번 컬럼 — 열처리/연삭 행에만 존재 (창고 실물 조회 키: 실물은 이전공정 품번으로 창고에 적재).
    const hasPrevItem = rows.some((r) => r.prevItemNo != null);
    // [C1] 실증/기록만 컬럼 — 열처리/연삭 행에만 존재 (backedQty = 창고 실물 newest-first 배분).
    const hasSplit = rows.some((r) => r.backedQty != null);
    const totalPrev = rows.reduce((s, r) => s + Number(r.prevIn || 0), 0);
    const totalThis = rows.reduce((s, r) => s + Number(r.thisIn || 0), 0);
    const totalPending = rows.reduce((s, r) => s + Number(r.pendingQty || 0), 0);
    const totalBacked = rows.reduce((s, r) => s + (r.backedQty != null ? Number(r.backedQty) : 0), 0);
    const totalPaper = rows.reduce((s, r) => s + (r.paperQty != null ? Number(r.paperQty) : 0), 0);
    const totalAmount = rows.reduce((s, r) => s + (r.amount != null ? Number(r.amount) : 0), 0);
    const totalCumAmount = rows.reduce((s, r) => s + (r.cumAmount != null ? Number(r.cumAmount) : 0), 0);
    const totalUnpriced = rows.reduce((s, r) => s + (r.cumAmount == null ? Number(r.pendingQty || 0) : 0), 0);

    return (
        <>
            <div className={styles.panelStat}>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>생산계획 건수</span>
                    <span className={styles.panelStatValue}>{fmtNum(rows.length)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>{prevLabel} 합계</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalPrev)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>{thisLabel} 합계</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalThis)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>진행대기 합계 (=셀)</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalPending)}</span>
                </div>
                {hasSplit && (
                    <div className={styles.panelStatItem}>
                        <span className={styles.panelStatLabel}>실증(실행가능) 합계</span>
                        <span className={styles.panelStatValue}>{fmtNum(totalBacked)}</span>
                    </div>
                )}
                {hasSplit && totalPaper > 0 && (
                    <div className={styles.panelStatItem}>
                        <span className={styles.panelStatLabel}>기록만 합계</span>
                        <span className={styles.panelStatValue}>{fmtNum(totalPaper)}</span>
                    </div>
                )}
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>단독금액 합계(₩)</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalAmount)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>누적금액 합계(₩)</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalCumAmount)}</span>
                </div>
                {totalUnpriced > 0 && (
                    <div className={styles.panelStatItem}>
                        <span className={styles.panelStatLabel}>미가격 수량(누적 제외)</span>
                        <span className={styles.panelStatValue}>{fmtNum(totalUnpriced)}</span>
                    </div>
                )}
            </div>

            <table className={styles.traceTable}>
                <thead>
                    <tr>
                        <th className={styles.thLeft}>생산계획번호</th>
                        {hasPrevItem && (
                            <th className={styles.thLeft} title="이전 공정 산출품번 (생산계획 체인) — 창고 실물은 이 품번으로 적재되어 있어 창고재고 조회 시 이 품번으로 검색">
                                이전공정품번
                            </th>
                        )}
                        {hasPrevItem && (
                            <th title="이전공정품번의 외주창고(열처리=미성 계열/연삭=신진·지큐 계열, 불용 포함) 현재 실재고 — 0인데 진행대기>0이면 이 공정 실적(입고) 미기록 후보">
                                실물
                            </th>
                        )}
                        <th className={styles.thLeft}>공정품번</th>
                        <th className={styles.thLeft}>외주처</th>
                        <th>{prevLabel}</th>
                        <th>{thisLabel}</th>
                        <th>진행대기</th>
                        {hasSplit && (
                            <th title="실증 = 이전공정품번의 외주창고 실물을 최신 lot 부터 배분한 실행가능 수량 (실제 창고에 존재하는 수량만큼만 작업 진행 가능)">
                                실증
                            </th>
                        )}
                        {hasSplit && (
                            <th title="기록만 = 창고 실물이 뒷받침하지 않는 장부 대기 (실행 불가 — 과거층 기록잔존/SCM 실적 기록시차)">
                                기록만
                            </th>
                        )}
                        <th>외주단가</th>
                        <th>단독금액</th>
                        <th>누적금액</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r, i) => (
                        <tr key={`${r.prodPlanNo}-${r.itemNo}-${i}`}>
                            <td className={styles.tdLeft}>
                                {r.prodPlanNo || "-"}
                                {r.isFossil && (
                                    <span
                                        className={styles.fossilBadge}
                                        title={r.fossilReason === "cancelled"
                                            ? "기록잔재(취소마감): 수취 전량이 취소지시 귀속 + 하류 공정 기록 전무"
                                            : r.fossilReason === "downstream"
                                                ? "기록잔재(하류완결): 이 연삭품번의 완성창고 도착/조립 소비가 lot 최종활동 이후 lot 전량 이상 실측 + 최종활동 ≤2024 + 실물 하한 보전(창고 실물을 감추지 않는 lot만) — RC8b 자동분리"
                                                : "기록잔재(방치): 최종 작업일 2013-12-31 이전"}
                                    >
                                        {r.fossilReason === "downstream" ? "잔재(하류완결)" : "잔재"}
                                    </span>
                                )}
                            </td>
                            {hasPrevItem && (
                                <td className={styles.tdLeft}>
                                    <div>{r.prevItemNo || "-"}</div>
                                    {r.prevItemName && <div className={styles.traceItemName}>{r.prevItemName}</div>}
                                </td>
                            )}
                            {hasPrevItem && (
                                <td className={styles.traceNum}>
                                    {r.prevItemStock == null ? "-" : fmtNum(r.prevItemStock)}
                                    {r.prevItemStock === 0 && Number(r.pendingQty || 0) > 0 && (
                                        <span
                                            className={styles.stockZeroBadge}
                                            title="이전공정품번의 외주창고 실재고 0 — 실물은 이미 다음 공정으로 이동했는데 이 공정 실적(입고)이 미기록일 가능성"
                                        >
                                            실물0
                                        </span>
                                    )}
                                    {r.prevItemStock != null && r.prevItemStock > 0
                                        && Number(r.paperQty || 0) > 0
                                        && String(r.lastTouch || "") >= "20250101" && (
                                        <span
                                            className={styles.stockShortBadge}
                                            title="실물 미달: 현행(2025~) lot 인데 창고 실물이 대기수량을 다 채우지 못함 — SCM 외주실적(입고) 기록 지연/미기록 추적 대상 (제3화석층 형성 차단 루프)"
                                        >
                                            실물부족
                                        </span>
                                    )}
                                </td>
                            )}
                            <td className={styles.tdLeft}>
                                <div>{r.itemNo || "-"}</div>
                                {r.itemName && <div className={styles.traceItemName}>{r.itemName}</div>}
                            </td>
                            <td className={styles.tdLeft}>{r.vendorName || "-"}</td>
                            <td className={styles.traceNum}>{fmtNum(r.prevIn)}</td>
                            <td className={styles.traceNum}>{fmtNum(r.thisIn)}</td>
                            <td className={styles.traceNum}>{fmtNum(r.pendingQty)}</td>
                            {hasSplit && (
                                <td className={styles.traceNum}>{r.backedQty != null ? fmtNum(r.backedQty) : "-"}</td>
                            )}
                            {hasSplit && (
                                <td className={styles.traceNum}>
                                    {r.paperQty != null ? fmtNum(r.paperQty) : "-"}
                                </td>
                            )}
                            <td className={styles.traceNum}>{r.unitPrice != null ? fmtNum(r.unitPrice) : "-"}</td>
                            <td className={styles.traceNum}>{r.amount != null ? fmtNum(r.amount) : "-"}</td>
                            <td className={styles.traceNum}>{r.cumAmount != null ? fmtNum(r.cumAmount) : "미가격"}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </>
    );
}

// 완성재고: 자사 제품자재창고 실재고 품목 테이블 + 통계.
//   재고금액 = 수량 × 누적 외주가공비(가공+열처리+연삭 단가 합) — 단가 미비 품목은 "미가격"(0원 합산 없음).
function WarehouseView({ rows }) {
    const totalQty = rows.reduce((s, r) => s + Number(r.qty || 0), 0);
    const totalStockAmount = rows.reduce((s, r) => s + (r.stockAmount != null ? Number(r.stockAmount) : 0), 0);
    const totalUnpriced = rows.reduce((s, r) => s + (r.stockAmount == null ? Number(r.qty || 0) : 0), 0);

    return (
        <>
            <div className={styles.panelStat}>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>품목수</span>
                    <span className={styles.panelStatValue}>{fmtNum(rows.length)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>완성재고 합계</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalQty)}</span>
                </div>
                <div className={styles.panelStatItem}>
                    <span className={styles.panelStatLabel}>재고금액 합계(₩)</span>
                    <span className={styles.panelStatValue}>{fmtNum(totalStockAmount)}</span>
                </div>
                {totalUnpriced > 0 && (
                    <div className={styles.panelStatItem}>
                        <span className={styles.panelStatLabel}>미가격 수량(금액 제외)</span>
                        <span className={styles.panelStatValue}>{fmtNum(totalUnpriced)}</span>
                    </div>
                )}
            </div>

            <table className={styles.traceTable}>
                <thead>
                    <tr>
                        <th className={styles.thLeft}>품번</th>
                        <th className={styles.thLeft}>품명</th>
                        <th className={styles.thLeft}>규격</th>
                        <th>수량</th>
                        <th>누적단가</th>
                        <th>재고금액</th>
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
                            <td className={styles.traceNum}>{r.stockUnitPrice != null ? fmtNum(r.stockUnitPrice) : "-"}</td>
                            <td className={styles.traceNum}>{r.stockAmount != null ? fmtNum(r.stockAmount) : "미가격"}</td>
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
 *   target: {model:string, wanNo?:string, part:string, proc:number, procName:string}|null,
 *   loading: boolean, error: string|null, rows: Array,
 *   onClose: () => void,
 * }} props
 */
export default function DrilldownPanel({ target, anchor, loading, error, rows, onClose }) {
    if (!target) return null;

    // 클릭한 셀(anchor) 위쪽에 팝오버 배치 — 위 공간 부족 시 아래로 플립. 뷰포트 클램프. (position:fixed 기준 = 뷰포트 좌표)
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const W = Math.min(1080, vw - 24);
    const GAP = 10;
    let popStyle;
    if (anchor) {
        const left = Math.max(8, Math.min(anchor.cx - W / 2, vw - W - 8));
        const spaceAbove = anchor.top - GAP - 8;
        const spaceBelow = vh - anchor.bottom - GAP - 8;
        if (spaceAbove >= 150) {
            // 클릭한 숫자 '바로 위'에 배치 — 하단을 숫자 위에 고정하고, 데이터가 다 보이도록 위 공간만큼 성장(내용이 넘칠 때만 스크롤).
            popStyle = { left, width: W, bottom: Math.round(vh - anchor.top + GAP), maxHeight: Math.round(spaceAbove) };
        } else {
            // 예외: 숫자가 화면 최상단이라 위 공간이 거의 없을 때만 아래로.
            popStyle = { left, width: W, top: Math.round(anchor.bottom + GAP), maxHeight: Math.round(Math.max(200, spaceBelow)) };
        }
    } else {
        popStyle = { left: Math.max(8, (vw - W) / 2), width: W, top: 60, maxHeight: vh - 120 };
    }

    // 완성재고만 창고재고 소스(자사 제품자재창고). 가공/열처리/연삭은 전부 생산계획번호 단위 추적.
    // row.kind가 우선, 없으면 proc로 판별(완성만 warehouse).
    const isCompleted = String(target.proc) === "완성";
    const isWarehouse =
        rows.length > 0 ? rows[0].kind === "warehouse" : isCompleted;

    const titleText = isCompleted
        ? "제품자재창고 완성재고 추적"
        : "생산계획 추적";

    // 2026-07-01 재설계 + 2026-07-02 STAGE B + 2026-07-03 C1: 셀 수량(실증/기록만 포함)·금액 = Σ(드릴다운 행) 정확 일치.
    const reconNote =
        "셀 진행대기수량(실증/기록만 각각)·단독금액·누적금액 = 아래 생산계획별 값의 합계입니다. " +
        "실증 = 외주창고 실물을 최신 lot 부터 배분한 실행가능 수량, 기록만 = 실물 없는 장부 대기. " +
        "누적금액은 가공~이 공정 단가가 모두 있는 행만 산정하며, 미비 행은 '미가격'으로 표시됩니다(0원 합산 없음).";

    return (
        <div className={styles.overlay} onMouseDown={onClose}>
            <div className={styles.popover} style={popStyle} onMouseDown={(e) => e.stopPropagation()}>
                <div className={styles.panelHeader}>
                    <div>
                        <h2 className={styles.panelTitle}>{titleText}</h2>
                        <div className={styles.panelSubtitle}>
                            <span className={styles.panelChip}>{target.model}</span>
                            {(target.displayNo || target.wanNo) && (
                                <span className={styles.panelChip}>{target.displayNo || target.wanNo}</span>
                            )}
                            {target.part && <span className={styles.panelChip}>{target.part}</span>}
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
                            <p>{isCompleted ? "제품자재창고 완성재고 품목이 없습니다." : "추적된 생산계획이 없습니다."}</p>
                        </div>
                    ) : isWarehouse ? (
                        <WarehouseView rows={rows} />
                    ) : (
                        <>
                            <div className={styles.panelNote}>{reconNote}</div>
                            <PlanView rows={rows} />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

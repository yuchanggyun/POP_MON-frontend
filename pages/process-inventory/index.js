// 브레이커 외주 공정별 재고 모니터링 — 메인 페이지 (Task 5 + 6)
// 매트릭스(기종→부품 × 가공/열처리/연삭 × 진행대기수량) + 공정흐름 밴드 + 필터 + 30초 폴링 + 셀 드릴다운.
// Consumes: GET /api/process-inventory/matrix, GET /api/process-inventory/trace.
// 진행대기수량 소스(공정별 상이, 비중첩 순차 파이프라인):
//   가공 = 작업지시−생산입고(미입고 WO), 열처리 = 미성외주창고 실재고, 연삭 = 신진외주창고 실재고.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./ProcessInventory.module.css";
import DrilldownPanel from "./DrilldownPanel";
import { RefreshIcon, LoaderIcon, AlertIcon, PlayIcon, PauseIcon, ArrowIcon } from "./icons";

// 화면 표시 공정 순서(가공 → 열처리 → 연삭). 266(가공+열처리 번들)은 가공 컬럼으로 접힘(실측 ~0건).
const PROC_COLUMNS = [
    { proc: 256, name: "가공" },
    { proc: 257, name: "열처리" },
    { proc: 258, name: "연삭" },
];

// 완성재고 가상 컬럼 키 — 연삭 오른쪽에 배치. ProcSeq 아님(자사 제품자재창고 실재고).
const COMPLETED_PROC = "완성";
const COMPLETED_NAME = "완성재고";

// 부품 4종(표시 순서 고정).
const PART_ORDER = ["실린더", "피스톤", "프론트헤드", "백헤드"];

const POLL_MS = 30000;
const COMPANY_SEQ = 1;
const FACT_UNIT = 0;

const fmtNum = (n) => Number(n || 0).toLocaleString("ko-KR");

export default function ProcessInventoryPage() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [cells, setCells] = useState([]);
    const [summary, setSummary] = useState([]);
    const [completed, setCompleted] = useState([]);
    const [completedSummary, setCompletedSummary] = useState(null);
    const [updatedAt, setUpdatedAt] = useState(null);

    // 필터 상태
    const [modelFilter, setModelFilter] = useState("전체");
    const [partChecks, setPartChecks] = useState(() =>
        PART_ORDER.reduce((acc, p) => ({ ...acc, [p]: true }), {})
    );
    const [custFilter, setCustFilter] = useState("전체");
    const [autoRefresh, setAutoRefresh] = useState(true);

    // 드릴다운 상태
    const [traceTarget, setTraceTarget] = useState(null);
    const [traceLoading, setTraceLoading] = useState(false);
    const [traceError, setTraceError] = useState(null);
    const [traceRows, setTraceRows] = useState([]);

    const abortRef = useRef(null);

    // ── 매트릭스 로드 ─────────────────────────────────────────
    const fetchMatrix = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        setError(null);
        try {
            const res = await fetch(
                `/api/process-inventory/matrix?companySeq=${COMPANY_SEQ}&factUnit=${FACT_UNIT}`
            );
            const json = await res.json();
            if (!res.ok || !json.ok) {
                throw new Error(json?.error || `서버 오류 (HTTP ${res.status})`);
            }
            const data = json.data || {};
            setCells(Array.isArray(data.cells) ? data.cells : []);
            setSummary(Array.isArray(data.summary) ? data.summary : []);
            setCompleted(Array.isArray(data.completed) ? data.completed : []);
            setCompletedSummary(data.completedSummary || null);
            setUpdatedAt(new Date());
        } catch (err) {
            setError(err instanceof Error ? err.message : "알 수 없는 오류");
        } finally {
            if (!silent) setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchMatrix(false);
    }, [fetchMatrix]);

    // 30초 자동 폴링 (silent = 화면 깜빡임 없이 갱신)
    useEffect(() => {
        if (!autoRefresh) return undefined;
        const id = setInterval(() => fetchMatrix(true), POLL_MS);
        return () => clearInterval(id);
    }, [autoRefresh, fetchMatrix]);

    // ── 파생 데이터: 기종 목록, 부품 필터, 피벗 ───────────────
    // 완성재고 전용 기종도 필터에 노출되도록 cells + completed 를 합집합.
    const modelOptions = useMemo(() => {
        const set = new Set(cells.map((c) => c.model).filter(Boolean));
        for (const c of completed) if (c.model) set.add(c.model);
        return Array.from(set).sort((a, b) => a.localeCompare(b, "ko-KR"));
    }, [cells, completed]);

    const activeParts = useMemo(
        () => PART_ORDER.filter((p) => partChecks[p]),
        [partChecks]
    );

    // (기종|부품) → {proc → cell} 피벗. 필터(기종/부품) 적용.
    // WIP(가공/열처리/연삭) 셀뿐 아니라 완성재고만 있는 (기종|부품)도 행으로 포함한다
    //   — 완성재고의 ~50%가 진행중 WIP이 없어(이미 완성돼 창고 적재) WIP 셀에 없기 때문.
    const pivot = useMemo(() => {
        const byModel = new Map();
        const ensurePart = (model, part) => {
            if (!byModel.has(model)) byModel.set(model, new Map());
            const partMap = byModel.get(model);
            if (!partMap.has(part)) partMap.set(part, {});
            return partMap.get(part);
        };
        for (const c of cells) {
            if (modelFilter !== "전체" && c.model !== modelFilter) continue;
            if (!activeParts.includes(c.part)) continue;
            ensurePart(c.model, c.part)[c.proc] = c;
        }
        // 완성재고 전용 (기종|부품) 행 병합(WIP 없이 완성만 있는 경우).
        for (const c of completed) {
            if (modelFilter !== "전체" && c.model !== modelFilter) continue;
            if (!activeParts.includes(c.part)) continue;
            ensurePart(c.model, c.part); // procCells 없이 빈 객체로 존재 보장
        }
        // 정렬된 행 배열 생성
        const rows = [];
        const models = Array.from(byModel.keys()).sort((a, b) => a.localeCompare(b, "ko-KR"));
        for (const model of models) {
            const partMap = byModel.get(model);
            const parts = PART_ORDER.filter((p) => partMap.has(p));
            parts.forEach((part, idx) => {
                rows.push({
                    model,
                    part,
                    procCells: partMap.get(part),
                    isFirstOfModel: idx === 0,
                    modelRowSpan: parts.length,
                });
            });
        }
        return rows;
    }, [cells, completed, modelFilter, activeParts]);

    // 완성재고 조회 맵 — (기종|부품) → 수량. 셀 렌더/드릴다운에서 사용.
    const completedMap = useMemo(() => {
        const m = new Map();
        for (const c of completed) {
            m.set(`${c.model}|${c.part}`, Number(c.completedQty || 0));
        }
        return m;
    }, [completed]);

    // 공정별 요약(밴드) — 진행대기수량 총합. summary를 표시 순서로 정렬. 완성재고 chip 추가.
    const flowSummary = useMemo(() => {
        const byProc = new Map(summary.map((s) => [s.proc, s]));
        const procRow = PROC_COLUMNS.map((col) => {
            const s = byProc.get(col.proc) || { pendingQty: 0 };
            return {
                proc: col.proc,
                name: col.name,
                pendingQty: s.pendingQty || 0,
                completed: false,
            };
        });
        procRow.push({
            proc: COMPLETED_PROC,
            name: COMPLETED_NAME,
            pendingQty: completedSummary ? Number(completedSummary.pendingQty || 0) : 0,
            completed: true,
        });
        return procRow;
    }, [summary, completedSummary]);

    // ── 필터 핸들러 ──────────────────────────────────────────
    const togglePart = useCallback((part) => {
        setPartChecks((prev) => ({ ...prev, [part]: !prev[part] }));
    }, []);

    // ── 드릴다운 ─────────────────────────────────────────────
    const openTrace = useCallback(async (model, part, proc, procName) => {
        if (abortRef.current) abortRef.current.abort();
        const ctrl = new AbortController();
        abortRef.current = ctrl;

        setTraceTarget({ model, part, proc, procName });
        setTraceLoading(true);
        setTraceError(null);
        setTraceRows([]);
        try {
            const qs = new URLSearchParams({
                companySeq: String(COMPANY_SEQ),
                model,
                part,
                proc: String(proc),
            });
            const res = await fetch(`/api/process-inventory/trace?${qs.toString()}`, {
                signal: ctrl.signal,
            });
            const json = await res.json();
            if (!res.ok || !json.ok) {
                throw new Error(json?.error || `서버 오류 (HTTP ${res.status})`);
            }
            setTraceRows(Array.isArray(json.data?.rows) ? json.data.rows : []);
        } catch (err) {
            if (err.name === "AbortError") return;
            setTraceError(err instanceof Error ? err.message : "알 수 없는 오류");
        } finally {
            setTraceLoading(false);
        }
    }, []);

    const closeTrace = useCallback(() => {
        if (abortRef.current) abortRef.current.abort();
        setTraceTarget(null);
        setTraceRows([]);
        setTraceError(null);
    }, []);

    // ── 렌더: 매트릭스 셀 (공정별 단일 진행대기수량) ──────────
    const renderMetricCell = (cell, model, part, proc, procName) => {
        const value = cell ? cell.pendingQty : 0;
        const clickable = value > 0;
        const classNames = [styles.cell];
        if (value === 0) classNames.push(styles.cellZero);
        else classNames.push(styles.cellPending);
        if (clickable) classNames.push(styles.clickable);

        const hint = proc === 256 ? "클릭하여 생산계획(WO) 추적" : "클릭하여 외주창고 재고 품목 보기";
        return (
            <td
                className={classNames.join(" ")}
                onClick={clickable ? () => openTrace(model, part, proc, procName) : undefined}
                title={clickable ? hint : undefined}
            >
                {fmtNum(value)}
            </td>
        );
    };

    // ── 렌더: 완성재고 셀 (자사 제품자재창고 실재고, 연삭 오른쪽) ──
    const renderCompletedCell = (model, part) => {
        const value = completedMap.get(`${model}|${part}`) || 0;
        const clickable = value > 0;
        const classNames = [styles.cell, styles.cellComplete];
        if (value === 0) classNames.push(styles.cellZero);
        if (clickable) classNames.push(styles.clickable);
        return (
            <td
                className={classNames.join(" ")}
                onClick={clickable ? () => openTrace(model, part, COMPLETED_PROC, COMPLETED_NAME) : undefined}
                title={clickable ? "클릭하여 제품자재창고 완성재고 품목 보기" : undefined}
            >
                {fmtNum(value)}
            </td>
        );
    };

    return (
        <div className={styles.container}>
            {/* 헤더 */}
            <header className={styles.header}>
                <div className={styles.headerContent}>
                    <div className={styles.headerLeft}>
                        <div>
                            <h1 className={styles.title}>공정별 재고 모니터링 — 브레이커</h1>
                            <p className={styles.subtitle}>Breaker Process Inventory · 가공 · 열처리 · 연삭</p>
                        </div>
                    </div>
                    <div className={styles.headerRight}>
                        {updatedAt && (
                            <span className={styles.updatedAt}>
                                갱신 {updatedAt.toLocaleTimeString("ko-KR")}
                            </span>
                        )}
                        <button
                            onClick={() => fetchMatrix(false)}
                            disabled={loading}
                            className={`${styles.btn} ${styles.btnPrimary}`}
                        >
                            {loading ? <LoaderIcon className={styles.spinner} /> : <RefreshIcon />}
                            <span>{loading ? "조회중..." : "새로고침"}</span>
                        </button>
                        <button
                            onClick={() => setAutoRefresh((v) => !v)}
                            className={`${styles.btn} ${autoRefresh ? styles.btnWarning : styles.btnSecondary}`}
                        >
                            {autoRefresh ? <PauseIcon /> : <PlayIcon />}
                            <span>{autoRefresh ? "자동갱신 중지" : "자동갱신 30s"}</span>
                        </button>
                        <div className={styles.badge}>KSYSTEM</div>
                    </div>
                </div>
            </header>

            {/* 필터 바 */}
            <div className={styles.filterBar}>
                <div className={styles.filterGroup}>
                    <span className={styles.filterLabel}>기종</span>
                    <select
                        className={styles.select}
                        value={modelFilter}
                        onChange={(e) => setModelFilter(e.target.value)}
                    >
                        <option value="전체">전체 ({modelOptions.length})</option>
                        {modelOptions.map((m) => (
                            <option key={m} value={m}>{m}</option>
                        ))}
                    </select>
                </div>

                <div className={styles.filterGroup}>
                    <span className={styles.filterLabel}>부품</span>
                    <div className={styles.checkGroup}>
                        {PART_ORDER.map((p) => (
                            <label key={p} className={styles.checkItem}>
                                <input
                                    type="checkbox"
                                    checked={!!partChecks[p]}
                                    onChange={() => togglePart(p)}
                                />
                                {p}
                            </label>
                        ))}
                    </div>
                </div>

                <div className={styles.filterGroup}>
                    <span className={styles.filterLabel}>외주처</span>
                    <select
                        className={styles.select}
                        value={custFilter}
                        onChange={(e) => setCustFilter(e.target.value)}
                        title="외주처는 셀 드릴다운(생산계획 추적)에서 확인됩니다"
                    >
                        <option value="전체">전체</option>
                    </select>
                </div>
            </div>

            {/* 공정 흐름 요약 밴드 */}
            <div className={styles.flowBand}>
                {flowSummary.map((f, idx) => (
                    <React.Fragment key={f.proc}>
                        <div className={`${styles.flowCard} ${f.completed ? styles.flowCardComplete : ""}`}>
                            <div className={styles.flowCardHead}>
                                <span className={styles.flowProcName}>{f.name}</span>
                                <span className={styles.flowTag}>{f.completed ? "완성" : "진행공정"}</span>
                            </div>
                            <div className={styles.flowMetrics}>
                                <div className={styles.flowMetric}>
                                    <span className={styles.flowMetricLabel}>{f.completed ? "완성재고수량" : "진행대기수량"}</span>
                                    <span className={`${styles.flowMetricValue} ${f.completed ? styles.completeVal : styles.pendingVal}`}>{fmtNum(f.pendingQty)}</span>
                                </div>
                            </div>
                        </div>
                        {idx < flowSummary.length - 1 && (
                            <div className={styles.flowArrow}><ArrowIcon /></div>
                        )}
                    </React.Fragment>
                ))}
            </div>

            {/* 에러 배너 */}
            {error && (
                <div className={styles.errorContainer}>
                    <div className={styles.errorBox}>
                        <div className={styles.errorContent}>
                            <AlertIcon />
                            <div>
                                <p className={styles.errorTitle}>오류가 발생했습니다</p>
                                <p className={styles.errorMessage}>{error}</p>
                            </div>
                        </div>
                        <button onClick={() => fetchMatrix(false)} disabled={loading} className={styles.retryBtn}>
                            <RefreshIcon /> 재시도
                        </button>
                    </div>
                </div>
            )}

            {/* 매트릭스 */}
            <div className={styles.tableContainer}>
                {loading ? (
                    <div className={styles.loadingBox}>
                        <LoaderIcon className={styles.spinner} />
                        <p className={styles.loadingText}>데이터를 불러오는 중...</p>
                    </div>
                ) : pivot.length === 0 ? (
                    <div className={styles.tableWrapper}>
                        <div className={styles.noData}>
                            <div className={styles.noDataContent}>
                                <AlertIcon />
                                <div>
                                    <p className={styles.noDataTitle}>표시할 재고가 없습니다</p>
                                    <p className={styles.noDataText}>기종/부품 필터를 변경해 보세요</p>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className={styles.tableWrapper}>
                        <div className={styles.tableScroll}>
                            <table className={styles.table}>
                                <thead>
                                    <tr className={styles.groupRow}>
                                        <th className={styles.thModel} rowSpan={2}>기종</th>
                                        <th className={styles.thPart} rowSpan={2}>부품</th>
                                        {PROC_COLUMNS.map((col) => (
                                            <th key={col.proc}>{col.name}</th>
                                        ))}
                                        <th className={styles.thComplete}>{COMPLETED_NAME}</th>
                                    </tr>
                                    <tr className={styles.subRow}>
                                        {PROC_COLUMNS.map((col) => (
                                            <th key={col.proc} className={styles.subPending}>진행대기수량</th>
                                        ))}
                                        <th className={styles.subComplete}>실재고</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pivot.map((row, i) => (
                                        <tr
                                            key={`${row.model}-${row.part}`}
                                            className={`${styles.dataRow} ${i % 2 === 0 ? styles.rowEven : styles.rowOdd}`}
                                        >
                                            {row.isFirstOfModel && (
                                                <td className={styles.tdModel} rowSpan={row.modelRowSpan}>
                                                    {row.model}
                                                </td>
                                            )}
                                            <td className={styles.tdPart}>{row.part}</td>
                                            {PROC_COLUMNS.map((col) => {
                                                const cell = row.procCells[col.proc];
                                                return (
                                                    <React.Fragment key={col.proc}>
                                                        {renderMetricCell(cell, row.model, row.part, col.proc, col.name)}
                                                    </React.Fragment>
                                                );
                                            })}
                                            {renderCompletedCell(row.model, row.part)}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* 드릴다운 패널 */}
            <DrilldownPanel
                target={traceTarget}
                loading={traceLoading}
                error={traceError}
                rows={traceRows}
                onClose={closeTrace}
            />
        </div>
    );
}

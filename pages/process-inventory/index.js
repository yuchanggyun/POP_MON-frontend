// 브레이커 외주 공정별 재고 모니터링 — 메인 페이지 (Task 5 + 6) · 그리드 숫자·금액 폰트 확대 v2
// 매트릭스(기종→부품 × 가공/열처리/연삭 × 진행대기수량) + 공정흐름 밴드 + 필터 + 30초 폴링 + 셀 드릴다운.
// Consumes: GET /api/process-inventory/matrix, GET /api/process-inventory/trace.
// 진행대기수량 = 생산계획 기준(2026-07-01 재설계), per (연삭품번 리비전, 생산계획번호), floor@0:
//   가공 = 지시256−입고256, 열처리 = 입고256−입고257, 연삭 = 입고257−입고258 (SFC 생산입고 체인).
//   셀 = Σ per-PlanNo floored 진행대기 = 드릴다운(생산계획) 합계와 정확히 일치.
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
// 금액(원) 축약 표기: null(단가 미등록)=대시, 0=0, 그 외 천단위 콤마.
const fmtAmount = (n) => (n == null ? "—" : Number(n).toLocaleString("ko-KR"));
// 셀의 그룹 파워셀 품번(없으면 완성품번 폴백) / 그룹 기종(파워셀 기종 우선, 없으면 셀 기종).
//   kijongFromMaster 행(완성재고 전용/유니버스 전용)은 품목 마스터 기종을 그대로 사용 (M6).
const groupPcOf = (c) => (c.powerCell && c.powerCell.pcNo ? c.powerCell.pcNo : c.wanNo);
const groupKijongOf = (c) =>
    c.kijongFromMaster
        ? c.model
        : (c.powerCell && c.powerCell.kijong ? c.powerCell.kijong : c.model);

export default function ProcessInventoryPage() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [cells, setCells] = useState([]);
    const [summary, setSummary] = useState([]);
    const [completed, setCompleted] = useState([]);
    const [completedSummary, setCompletedSummary] = useState(null);
    const [allWan, setAllWan] = useState([]);
    const [updatedAt, setUpdatedAt] = useState(null);
    // [Task 6] 진행중 작업 배지 — /api/osp-work-log/active byCell 오버레이 (조회 전용).
    const [activeByCell, setActiveByCell] = useState({});

    // 필터 상태
    const [modelFilter, setModelFilter] = useState("전체");
    const [partChecks, setPartChecks] = useState(() =>
        PART_ORDER.reduce((acc, p) => ({ ...acc, [p]: true }), {})
    );
    const [custFilter, setCustFilter] = useState("전체");
    // 활동(대기/완성재고) 없는 연삭품번 행 숨김 — 기본 ON. OFF 시 전 유니버스(allWan) 행 표시.
    const [hideInactive, setHideInactive] = useState(true);
    // [R2/R3] 기록잔재 포함 — 기본 OFF(제외/분리). ON 시 전량취소마감·≤2013 방치 lot 포함 집계.
    const [includeFossil, setIncludeFossil] = useState(false);
    const [autoRefresh, setAutoRefresh] = useState(true);

    // 드릴다운 상태
    const [traceTarget, setTraceTarget] = useState(null);
    const [anchorRect, setAnchorRect] = useState(null); // 클릭 셀 위치(팝오버 앵커)
    const [traceLoading, setTraceLoading] = useState(false);
    const [traceError, setTraceError] = useState(null);
    const [traceRows, setTraceRows] = useState([]);
    const [fossilReport, setFossilReport] = useState(null);
    const [disusedWip, setDisusedWip] = useState([]); // 외주 불용창고 재공 실물 (정보성 — 대기 미가산)
    // [2026-07-03] 창고실물 대조 — 열처리/연삭 카드 배지 {257:{physicalQty,matchQty,matchPct,byWh},258:{...}}
    const [warehouseActual, setWarehouseActual] = useState(null);

    const abortRef = useRef(null);

    // ── 매트릭스 로드 ─────────────────────────────────────────
    // includeFossil 은 API 쿼리에 그대로 전달 — trace 호출과 동일 값이라 셀==Σ드릴다운 유지.
    const fetchMatrix = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        setError(null);
        // [Task 6] 진행중 작업 배지 — matrix와 병렬 조회, 실패해도 화면은 정상(graceful).
        fetch(`/api/osp-work-log/active?companySeq=${COMPANY_SEQ}`)
            .then((r) => r.json())
            .then((j) => setActiveByCell(j && j.ok ? (j.data.byCell || {}) : {}))
            .catch(() => setActiveByCell({}));
        try {
            const res = await fetch(
                `/api/process-inventory/matrix?companySeq=${COMPANY_SEQ}&factUnit=${FACT_UNIT}&includeFossil=${includeFossil ? 1 : 0}`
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
            setAllWan(Array.isArray(data.allWan) ? data.allWan : []);
            setFossilReport(data.fossilReport || null);
            setDisusedWip(Array.isArray(data.disusedWipReport) ? data.disusedWipReport : []);
            setWarehouseActual(data.warehouseActual || null);
            setUpdatedAt(new Date());
        } catch (err) {
            setError(err instanceof Error ? err.message : "알 수 없는 오류");
        } finally {
            if (!silent) setLoading(false);
        }
    }, [includeFossil]);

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
    // 기종 = 파워셀 기종(폴백 셀 기종). 완성재고 전용 기종도 노출되도록 cells + completed 합집합.
    // 활동 없는 품번 표시 시(hideInactive=false)에는 유니버스(allWan) 기종도 포함.
    const modelOptions = useMemo(() => {
        const set = new Set();
        for (const c of cells) { const m = groupKijongOf(c); if (m) set.add(m); }
        for (const c of completed) { const m = groupKijongOf(c); if (m) set.add(m); }
        if (!hideInactive) {
            for (const c of allWan) { const m = groupKijongOf(c); if (m) set.add(m); }
        }
        return Array.from(set).sort((a, b) => a.localeCompare(b, "ko-KR"));
    }, [cells, completed, allWan, hideInactive]);

    const activeParts = useMemo(
        () => PART_ORDER.filter((p) => partChecks[p]),
        [partChecks]
    );

    // (기종|파워셀|연삭품번 리비전) → {proc → cell} 3단 피벗. 필터(기종/부품) 적용.
    //   행 그룹 = 기종 → 파워셀 품번 → 연삭품번(리비전 포함, 예 B032-1001J). 각 리비전 = 한 행.
    //   백엔드 셀은 이미 (연삭품번 리비전, 공정)당 단일 집계(진행대기 = Σ per-PlanNo floored, byPlan=드릴다운 행).
    //   기종 = 파워셀의 기종(없으면 셀 기종 폴백). 중간 그룹 키 = 파워셀 품번(없으면 연삭품번 폴백).
    //   WIP(가공/열처리/연삭)뿐 아니라 완성재고만 있는 조합(wanNo)도 행으로 포함.
    const pivot = useMemo(() => {
        const byModel = new Map(); // model → Map(pc → Map(wanNo → {procCells, itemName}))
        const ensureWan = (model, pc, wanNo) => {
            if (!byModel.has(model)) byModel.set(model, new Map());
            const pcMap = byModel.get(model);
            if (!pcMap.has(pc)) pcMap.set(pc, new Map());
            const wanMap = pcMap.get(pc);
            if (!wanMap.has(wanNo)) wanMap.set(wanNo, { procCells: {}, itemName: "", ownPart: "", displayNo: "" });
            return wanMap.get(wanNo);
        };
        for (const c of cells) {
            const model = groupKijongOf(c);
            const pc = groupPcOf(c);
            if (modelFilter !== "전체" && model !== modelFilter) continue;
            if (!activeParts.includes(c.part)) continue;
            if (!c.wanNo) continue;
            const grp = ensureWan(model, pc, c.wanNo);
            // 리비전 분리로 (연삭품번, 공정)당 셀은 유일 — 그대로 배치.
            grp.procCells[c.proc] = {
                model: c.model, wanNo: c.wanNo, proc: c.proc, procName: c.procName,
                pendingQty: Number(c.pendingQty || 0),
                // [C1] 실증(창고 실물 배분)/기록만 — 열처리/연삭만 (가공은 null = 분리 비대상).
                backedQty: c.backedQty == null ? null : Number(c.backedQty),
                paperQty: c.paperQty == null ? null : Number(c.paperQty),
                backedAmount: c.backedAmount == null ? null : Number(c.backedAmount),
                backedCumAmount: c.backedCumAmount == null ? null : Number(c.backedCumAmount),
                amount: c.amount == null ? null : Number(c.amount),         // 단독(내 단가, priced portion)
                cumAmount: c.cumAmount == null ? null : Number(c.cumAmount), // 누적(전 단계 가격산정 수량만)
                unpricedQty: Number(c.unpricedQty || 0),                     // 누적 제외 미가격 수량 (C5/M4)
                fossilQty: Number(c.fossilQty || 0),                         // 기록잔재 기여분 (토글 ON일 때만 >0)
            };
            if (!grp.itemName && c.itemName) grp.itemName = c.itemName;
            if (!grp.ownPart && c.ownPart) grp.ownPart = c.ownPart; // 부품 컬럼(연삭품번 OWN 품명 분류)
            if (!grp.displayNo && c.wanDisplayNo) grp.displayNo = c.wanDisplayNo;
        }
        // 완성재고 전용 (기종|파워셀|연삭품번) 행 병합(WIP 없이 완성만 있는 경우).
        for (const c of completed) {
            const model = groupKijongOf(c);
            const pc = groupPcOf(c);
            if (modelFilter !== "전체" && model !== modelFilter) continue;
            if (!activeParts.includes(c.part)) continue;
            if (!c.wanNo) continue;
            const grp = ensureWan(model, pc, c.wanNo); // procCells 없이 존재 보장
            if (!grp.itemName && c.itemName) grp.itemName = c.itemName;
            if (!grp.ownPart && c.ownPart) grp.ownPart = c.ownPart;
            if (!grp.displayNo && c.wanDisplayNo) grp.displayNo = c.wanDisplayNo;
        }
        // [C3] 활동 없는 품번 표시(토글 OFF): 전 연삭품번 유니버스(allWan) 행 병합 — 전 수치 0으로 표현.
        if (!hideInactive) {
            for (const c of allWan) {
                const model = groupKijongOf(c);
                const pc = groupPcOf(c);
                if (modelFilter !== "전체" && model !== modelFilter) continue;
                if (!activeParts.includes(c.part)) continue;
                if (!c.wanNo) continue;
                const grp = ensureWan(model, pc, c.wanNo);
                if (!grp.itemName && c.itemName) grp.itemName = c.itemName;
                if (!grp.ownPart && c.ownPart) grp.ownPart = c.ownPart;
                if (!grp.displayNo && c.wanDisplayNo) grp.displayNo = c.wanDisplayNo;
            }
        }
        // 정렬된 행 배열 생성 (기종 asc → 파워셀 asc → 연삭품번 asc)
        const rows = [];
        const models = Array.from(byModel.keys()).sort((a, b) => a.localeCompare(b, "ko-KR"));
        for (const model of models) {
            const pcMap = byModel.get(model);
            const pcs = Array.from(pcMap.keys()).sort((a, b) => a.localeCompare(b, "ko-KR"));
            // 기종 rowSpan = 그 기종 전체 (파워셀×연삭품번) 행 수
            const modelRowSpan = pcs.reduce((n, p) => n + pcMap.get(p).size, 0);
            let modelPlaced = false;
            for (const pc of pcs) {
                const wanMap = pcMap.get(pc);
                const wanNos = Array.from(wanMap.keys()).sort((a, b) => a.localeCompare(b, "ko-KR"));
                wanNos.forEach((wanNo, idx) => {
                    const grp = wanMap.get(wanNo);
                    rows.push({
                        model,
                        powerCell: pc,
                        wanNo,
                        displayNo: grp.displayNo || wanNo, // 리비전 포함 실 연삭품번
                        itemName: grp.itemName || "",
                        ownPart: grp.ownPart || "",
                        procCells: grp.procCells,
                        isFirstOfModel: !modelPlaced,
                        modelRowSpan,
                        isFirstOfPc: idx === 0,
                        pcRowSpan: wanNos.length,
                    });
                    modelPlaced = true;
                });
            }
        }
        return rows;
    }, [cells, completed, allWan, hideInactive, modelFilter, activeParts]);

    // 완성재고 조회 맵 — (기종|파워셀|연삭품번) → {수량, 재고금액, 미가격수량}. 셀 렌더/드릴다운에서 사용.
    //   부품 필터는 completed 셀 단계에서 적용(연삭품번당 부품 셀 합산).
    //   재고금액 = 수량 × 누적 외주가공비(가공+열처리+연삭 단가 합) — 단가 미비 품목은 미가격으로 별도 집계.
    const completedMap = useMemo(() => {
        const m = new Map();
        for (const c of completed) {
            if (!activeParts.includes(c.part)) continue;
            const key = `${groupKijongOf(c)}|${groupPcOf(c)}|${c.wanNo}`;
            const prev = m.get(key) || { qty: 0, amount: 0, amountKnown: false, unpricedQty: 0, disusedQty: 0 };
            m.set(key, {
                qty: prev.qty + Number(c.completedQty || 0),
                amount: prev.amount + (c.stockAmount != null ? Number(c.stockAmount) : 0),
                amountKnown: prev.amountKnown || c.stockAmount != null,
                unpricedQty: prev.unpricedQty + (c.stockAmount == null ? Number(c.completedQty || 0) : 0),
                disusedQty: prev.disusedQty + Number(c.disusedQty || 0), // 불용창고분 (포함+구분표기)
            });
        }
        return m;
    }, [completed, activeParts]);

    // 공정별 요약(밴드) — 진행대기수량 + 외주금액 총합 + 미가격 커버리지. 완성재고 chip 추가.
    //   unpricedQty = 전 단계 단가 미비로 누적금액에서 제외된 수량(0원 흡수 금지 — 정직 커버리지, C5/M4).
    const flowSummary = useMemo(() => {
        const byProc = new Map(summary.map((s) => [s.proc, s]));
        const procRow = PROC_COLUMNS.map((col) => {
            const s = byProc.get(col.proc) || { pendingQty: 0, amount: 0, cumAmount: 0, unpricedQty: 0 };
            return {
                proc: col.proc,
                name: col.name,
                pendingQty: s.pendingQty || 0,
                // [C1] 실증/기록만 합 — 열처리/연삭만 (가공 null → 기존 표기 유지).
                backedQty: s.backedQty == null ? null : Number(s.backedQty),
                paperQty: s.paperQty == null ? null : Number(s.paperQty),
                backedAmount: Number(s.backedAmount || 0),
                backedCumAmount: Number(s.backedCumAmount || 0),
                amount: s.amount || 0,
                cumAmount: s.cumAmount || 0,
                unpricedQty: s.unpricedQty || 0,
                // [2026-07-03] 창고실물 대조(열처리/연삭 카드만 존재) — 가공 카드는 null.
                wa: warehouseActual ? warehouseActual[col.proc] || null : null,
                completed: false,
            };
        });
        procRow.push({
            proc: COMPLETED_PROC,
            name: COMPLETED_NAME,
            pendingQty: completedSummary ? Number(completedSummary.pendingQty || 0) : 0,
            // 완성재고 재고금액 = 수량 × 누적 외주가공비(가공+열처리+연삭) — 매트릭스와 동일 리졸버.
            amount: completedSummary ? Number(completedSummary.stockAmount || 0) : 0,
            cumAmount: 0,
            unpricedQty: completedSummary ? Number(completedSummary.unpricedQty || 0) : 0,
            disusedQty: completedSummary ? Number(completedSummary.disusedQty || 0) : 0, // 불용창고분 포함 표시
            completed: true,
        });
        return procRow;
    }, [summary, completedSummary, warehouseActual]);

    // ── 필터 핸들러 ──────────────────────────────────────────
    const togglePart = useCallback((part) => {
        setPartChecks((prev) => ({ ...prev, [part]: !prev[part] }));
    }, []);

    // ── 드릴다운 ─────────────────────────────────────────────
    const openTrace = useCallback(async (model, wanNo, part, proc, procName, displayNo, rect) => {
        if (abortRef.current) abortRef.current.abort();
        const ctrl = new AbortController();
        abortRef.current = ctrl;

        // 클릭 시점에 넘어온 셀 rect(뷰포트 기준)를 팝오버 앵커로 저장 — 드릴다운이 그 숫자 바로 위에 뜬다.
        if (rect) {
            setAnchorRect({ cx: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom });
        }
        // wanNo(base) 로 조회, displayNo(최신 리비전 실 연삭품번)는 패널 표시용.
        setTraceTarget({ model, wanNo, displayNo: displayNo || wanNo, part, proc, procName });
        setTraceLoading(true);
        setTraceError(null);
        setTraceRows([]);
        try {
            const qs = new URLSearchParams({
                companySeq: String(COMPANY_SEQ),
                model,
                wanNo,
                part,
                proc: String(proc),
                // 기록잔재 토글과 동일 게이트 — 셀==Σ드릴다운 불변식 유지 (두 토글 상태 공통).
                includeFossil: includeFossil ? "1" : "0",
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
    }, [includeFossil]);

    const closeTrace = useCallback(() => {
        if (abortRef.current) abortRef.current.abort();
        setTraceTarget(null);
        setTraceRows([]);
        setTraceError(null);
    }, []);

    // ── 렌더: 매트릭스 셀 (진행대기수량 + 금액) ──────────
    //   셀 값 = 그 연삭품번(리비전)·공정의 진행대기 = Σ per-PlanNo floored. 클릭 시 생산계획 드릴다운(Σ==셀).
    //   openTrace 는 셀 자신의 model/wanNo(리비전 연삭품번)로 호출 — 그 품번의 공정별 PlanNo 추적.
    //   [C1 2026-07-03] 열처리/연삭: 주 숫자 = 실증(backedQty — 창고 실물이 뒷받침하는 실행가능 수량),
    //   초과분은 '기록만 m' 서브라인(숨김 금지). 주 금액도 실증수량 기준(총액은 툴팁).
    //   업무 규칙: "실제 창고에 존재하는 수량만큼만 작업이 진행 가능하다".
    const renderMetricCell = (cell, proc, procName, displayNo, wanNo, model) => {
        const value = cell ? cell.pendingQty : 0;
        const backed = cell && cell.backedQty != null ? Number(cell.backedQty) : null; // 실증(실행가능)
        const paper = cell && cell.paperQty != null ? Number(cell.paperQty) : 0;       // 기록만
        const amount = cell ? cell.amount : null;         // 단독(내 단가, priced portion) — 전체 대기 기준
        const cumAmount = cell ? cell.cumAmount : null;   // 누적(전 단계 가격산정 수량만) — 전체 대기 기준
        const backedAmount = cell ? cell.backedAmount : null;       // 단독 — 실증수량 기준(주 표기)
        const backedCumAmount = cell ? cell.backedCumAmount : null; // 누적 — 실증수량 기준(주 표기)
        const unpricedQty = cell ? Number(cell.unpricedQty || 0) : 0; // 누적 제외 미가격 수량
        const fossilQty = cell ? Number(cell.fossilQty || 0) : 0;     // 기록잔재 기여분(토글 ON)
        const split = backed != null; // 열처리/연삭 셀 — 실증/기록만 분리 표기
        const clickable = value > 0;
        const dispAmt = split ? backedAmount : amount;
        const dispCum = split ? backedCumAmount : cumAmount;
        const onCell = clickable
            ? (e) => openTrace(model, wanNo, "", proc, procName, displayNo, e.currentTarget.getBoundingClientRect())
            : undefined;
        const hint = "클릭하여 생산계획 추적"
            + (split ? ` · 실증 ${fmtNum(backed)} + 기록만 ${fmtNum(paper)} = 총 대기 ${fmtNum(value)}` : "");
        const qtyCls = [styles.tdQty, styles.groupStart];
        if (value === 0) qtyCls.push(styles.cellZero); else qtyCls.push(styles.cellPending);
        if (clickable) qtyCls.push(styles.clickable);
        // [Task 6] 진행중 작업 배지 — osp-work-log active 세션 오버레이 (조회 전용).
        const act = activeByCell[`${wanNo}|${proc}`];
        return (
            <>
                <td className={qtyCls.join(" ")} onClick={onCell} title={clickable ? hint : undefined}>
                    <div className={styles.cellQty}>{(split ? backed : value) > 0 ? fmtNum(split ? backed : value) : ""}</div>
                    {fossilQty > 0 && (
                        <div className={styles.cellFossil} title="기록잔재(전량취소마감/2013년 이전 방치 lot) 기여 수량 — '기록잔재 포함' 토글 ON">
                            잔재 {fmtNum(fossilQty)}
                        </div>
                    )}
                    {act && act.activeCount > 0 && (
                        <div className={styles.cellWorking} title={`진행중 세션 ${act.activeCount} · 최근 시작 ${act.lastStart || ""}`}>
                            작업중 {act.activeCount}
                        </div>
                    )}
                </td>
                <td className={styles.tdSub} title={split ? "기록만 = 창고 실물이 뒷받침하지 않는 장부 대기(실행 불가)" : "가공은 실증/기록만 분리 대상 아님"}>
                    {split && paper > 0 ? fmtNum(paper) : ""}
                </td>
                <td className={`${styles.tdSub} ${styles.tdSubAmber}`} title="미가격 = 가공~이 공정 단가 미비로 누적금액에서 제외된 수량 (0원 합산 없음)">
                    {unpricedQty > 0 ? fmtNum(unpricedQty) : ""}
                </td>
                <td className={clickable ? `${styles.tdAmt} ${styles.clickable}` : styles.tdAmt} onClick={onCell}
                    title={split ? `단독 = 이 공정 외주단가 × 실증수량 (전체 대기 기준 총액 ₩${fmtAmount(amount)})` : "단독 = 이 공정 외주단가 × 수량 (단가 있는 수량만)"}>
                    {dispAmt != null && dispAmt > 0 ? `₩${fmtAmount(dispAmt)}` : ""}
                </td>
                <td className={clickable ? `${styles.tdAmt} ${styles.tdAmtCum} ${styles.clickable}` : `${styles.tdAmt} ${styles.tdAmtCum}`} onClick={onCell}
                    title={split ? `누적 = 가공~이 공정 단가 합 × 실증수량 (전체 대기 기준 총액 ₩${fmtAmount(cumAmount)})` : "누적 = 가공~이 공정 단가 합 × 수량 (전 단계 단가가 모두 있는 수량만)"}>
                    {dispCum != null && dispCum > 0 ? `₩${fmtAmount(dispCum)}` : ""}
                </td>
            </>
        );
    };

    // ── 렌더: 완성재고 셀 (자사 제품자재창고 실재고, 연삭 오른쪽) ──
    //   트레이스는 (기종|연삭품번)으로 조회. 완성재고 trace는 model/wanNo 필터(part는 비움 = 전 부품).
    const renderCompletedCell = (model, powerCell, wanNo, displayNo) => {
        const e = completedMap.get(`${model}|${powerCell}|${wanNo}`)
            || { qty: 0, amount: 0, amountKnown: false, unpricedQty: 0, disusedQty: 0 };
        const value = e.qty;
        const clickable = value > 0;
        const onCell = clickable
            ? (ev) => openTrace(model, wanNo, "", COMPLETED_PROC, COMPLETED_NAME, displayNo, ev.currentTarget.getBoundingClientRect())
            : undefined;
        const qtyCls = [styles.tdQty, styles.cellComplete];
        if (value === 0) qtyCls.push(styles.cellZero);
        if (clickable) qtyCls.push(styles.clickable);
        return (
            <>
                <td className={qtyCls.join(" ")} onClick={onCell} title={clickable ? "클릭하여 제품자재창고 완성재고 품목 보기" : undefined}>
                    <div className={styles.cellQty}>{value > 0 ? fmtNum(value) : ""}</div>
                </td>
                <td className={`${styles.tdSub} ${styles.tdDisused} ${styles.cellComplete}`} title="불용창고(제품자재_불용 등) 실재고 — 완성재고 총계에 포함, 구분 표기">
                    {e.disusedQty > 0 ? fmtNum(e.disusedQty) : ""}
                </td>
                <td className={`${styles.tdSub} ${styles.tdSubAmber} ${styles.cellComplete}`} title="미가격 = 누적단가(가공+열처리+연삭) 미비로 재고금액에서 제외된 수량">
                    {e.unpricedQty > 0 ? fmtNum(e.unpricedQty) : ""}
                </td>
                <td className={clickable ? `${styles.tdAmt} ${styles.cellComplete} ${styles.clickable}` : `${styles.tdAmt} ${styles.cellComplete}`} onClick={onCell}
                    title="재고금액 = 수량 × 누적 외주가공비(가공+열처리+연삭 단가 합) — 장부금액 아님">
                    {e.amountKnown && e.amount > 0 ? `₩${fmtAmount(e.amount)}` : ""}
                </td>
            </>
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
                        <a
                            href="/process-inventory-guide.html"
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`${styles.btn} ${styles.btnSecondary}`}
                            title="이 화면 사용법과 연관 입력화면(사내외주 생산실적 등) 설명 · 새 창"
                        >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                            </svg>
                            <span>교육 매뉴얼</span>
                        </a>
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

                <div className={styles.filterGroup}>
                    <label className={styles.checkItem} title="OFF 시 진행대기·완성재고가 모두 0인 연삭품번(전체 이력 품번)도 행으로 표시합니다">
                        <input
                            type="checkbox"
                            checked={hideInactive}
                            onChange={() => setHideInactive((v) => !v)}
                        />
                        활동 없는 품번 숨기기
                    </label>
                    <label
                        className={styles.checkItem}
                        title={
                            "ON 시 기록잔재 lot(수취 전량 취소지시 마감 / 2013년 이전 방치 / 연삭 하류완결[RC8b: " +
                            "완성도착·조립소비 증거 전량 + ≤2024 + 실물 하한 보전])도 집계에 포함합니다. " +
                            "기본 OFF = 분리(삭제 아님)." +
                            (fossilReport && Array.isArray(fossilReport.byProc)
                                ? " 현재 분리량: " + fossilReport.byProc.map((b) => `${b.procName} ${fmtNum(b.qty)}`).join(" / ")
                                : "") +
                            (fossilReport && fossilReport.byReason && fossilReport.byReason.downstream
                                ? ` (그중 하류완결 ${fmtNum(fossilReport.byReason.downstream.qty)})`
                                : "")
                        }
                    >
                        <input
                            type="checkbox"
                            checked={includeFossil}
                            onChange={() => setIncludeFossil((v) => !v)}
                        />
                        기록잔재 포함
                    </label>
                    <span className={styles.filterLabel}>
                        표시 {fmtNum(pivot.length)}행 / 전체 {fmtNum(allWan.length)}품번
                    </span>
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
                                    <span className={styles.flowMetricLabel}>{f.completed ? "완성재고수량" : (f.backedQty != null ? "실행가능(실증)" : "진행대기수량")}</span>
                                    <span
                                        className={`${styles.flowMetricValue} ${f.completed ? styles.completeVal : styles.pendingVal}`}
                                        title={f.backedQty != null
                                            ? `총 진행대기 ${fmtNum(f.pendingQty)} = 실증 ${fmtNum(f.backedQty)} + 기록만 ${fmtNum(f.paperQty)}. ` +
                                              "실증 = 창고 실물이 뒷받침하는 실행가능 수량 (실제 창고에 존재하는 수량만큼만 작업 진행 가능)"
                                            : undefined}
                                    >
                                        {fmtNum(f.backedQty != null ? f.backedQty : f.pendingQty)}
                                    </span>
                                </div>
                                {!f.completed && f.backedQty != null && f.paperQty > 0 && (
                                    <div className={styles.flowMetric}>
                                        <span className={styles.flowMetricLabel}>기록만</span>
                                        <span
                                            className={styles.flowMetricPaper}
                                            title="창고 실물이 뒷받침하지 않는 장부 대기(실행 불가) — 과거층 기록잔존 + SCM 실적 기록시차. 총 진행대기 = 실증 + 기록만"
                                        >
                                            {fmtNum(f.paperQty)}
                                        </span>
                                    </div>
                                )}
                                {!f.completed && f.wa && (
                                    <div className={styles.flowMetric}>
                                        <span className={styles.flowMetricLabel}>창고실물 · 장부실증</span>
                                        <span
                                            className={styles.flowMetricActual}
                                            title={
                                                "창고실물 = 외주창고 표준 실재고(불용 포함). " +
                                                "장부실증 = 화면 진행대기 중 실물로 뒷받침되는 비율(품목단위 대조 — 실증합/대기합) — 낮을수록 기록만 남은 대기가 많다는 경보. " +
                                                `(실물커버: 실물 중 화면에 잡힌 비율 ${Math.round((f.wa.matchPct || 0) * 100)}%) ` +
                                                "차이 원인: 기록만 잔존한 과거층 + SCM 외주실적 기록시차, 일부 불용이동/기타·이동. 창고별: " +
                                                (Array.isArray(f.wa.byWh) && f.wa.byWh.length > 0
                                                    ? f.wa.byWh.map((w) => `${w.whName} ${fmtNum(w.qty)}`).join(" / ")
                                                    : "-") +
                                                (f.wa.disusedPhysicalQty > 0
                                                    ? `. ⚠ 불용창고 실물 ${fmtNum(f.wa.disusedPhysicalQty)} 중 ${fmtNum(f.wa.disusedMatchQty)}개가 실증에 포함 — 불용 소재는 '진행 가능'으로 읽지 말 것`
                                                    : "")
                                            }
                                        >
                                            {fmtNum(f.wa.physicalQty)} · {Math.round((f.wa.screenPct || 0) * 100)}%
                                        </span>
                                    </div>
                                )}
                                {f.amount > 0 && (
                                    <div className={styles.flowMetric}>
                                        <span className={styles.flowMetricLabel}>{f.completed ? "재고금액(₩)" : (f.backedQty != null ? "단독금액(실증)(₩)" : "단독금액(₩)")}</span>
                                        <span
                                            className={f.completed ? `${styles.flowMetricAmount} ${styles.flowMetricCum}` : styles.flowMetricAmount}
                                            title={!f.completed && f.backedQty != null ? `전체 대기 기준 총액 ₩${fmtAmount(f.amount)}` : undefined}
                                        >
                                            {fmtAmount(f.completed ? f.amount : (f.backedQty != null ? f.backedAmount : f.amount))}
                                        </span>
                                    </div>
                                )}
                                {!f.completed && f.cumAmount > 0 && (
                                    <div className={styles.flowMetric}>
                                        <span className={styles.flowMetricLabel}>{f.backedQty != null ? "누적금액(실증)(₩)" : "누적금액(₩)"}</span>
                                        <span
                                            className={`${styles.flowMetricAmount} ${styles.flowMetricCum}`}
                                            title={f.backedQty != null ? `전체 대기 기준 총액 ₩${fmtAmount(f.cumAmount)}` : undefined}
                                        >
                                            {fmtAmount(f.backedQty != null ? f.backedCumAmount : f.cumAmount)}
                                        </span>
                                    </div>
                                )}
                                {f.completed && f.disusedQty > 0 && (
                                    <div className={styles.flowMetric}>
                                        <span className={styles.flowMetricLabel}>불용창고분</span>
                                        <span
                                            className={styles.flowMetricUnpriced}
                                            title="불용창고(제품자재_불용 등) 실재고 — 완성재고 총계에 포함, 구분 표기"
                                        >
                                            {fmtNum(f.disusedQty)}개 포함
                                        </span>
                                    </div>
                                )}
                                {f.completed && disusedWip.length > 0 && (
                                    <div className={styles.flowMetric}>
                                        <span className={styles.flowMetricLabel}>외주불용 재공</span>
                                        <span
                                            className={styles.flowMetricUnpriced}
                                            title={"외주 불용창고의 가공·열처리 산출품 실물 — 진행대기 컬럼과 이중계상하지 않도록 별도 표기: "
                                                + disusedWip.map((w) => `${w.whName} ${fmtNum(w.qty)}`).join(" / ")}
                                        >
                                            {fmtNum(disusedWip.reduce((s, w) => s + (w.qty || 0), 0))}개 별도
                                        </span>
                                    </div>
                                )}
                                {f.unpricedQty > 0 && (
                                    <div className={styles.flowMetric}>
                                        <span className={styles.flowMetricLabel}>미가격(단가미비)</span>
                                        <span
                                            className={styles.flowMetricUnpriced}
                                            title={f.completed
                                                ? "누적단가(가공+열처리+연삭) 미비로 재고금액에서 제외된 수량 — 0원 합산 없이 명시 보고"
                                                : "전 단계 단가 미비로 누적금액에서 제외된 수량 — 0원 합산 없이 명시 보고"}
                                        >
                                            {fmtNum(f.unpricedQty)}개 제외
                                        </span>
                                    </div>
                                )}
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
                                        <th className={styles.thPc} rowSpan={2}>파워셀 품번</th>
                                        <th className={styles.thWan} rowSpan={2}>연삭품번</th>
                                        <th className={styles.thPart} rowSpan={2}>부품</th>
                                        {PROC_COLUMNS.map((col) => (
                                            <th key={col.proc} colSpan={5} className={styles.thProcGroup}>{col.name}</th>
                                        ))}
                                        <th className={styles.thComplete} colSpan={4}>{COMPLETED_NAME}</th>
                                    </tr>
                                    <tr className={styles.subRow}>
                                        {PROC_COLUMNS.map((col) => (
                                            <React.Fragment key={col.proc}>
                                                <th className={`${styles.subPending} ${styles.subGroupStart}`}
                                                    title={col.proc !== 256
                                                        ? "실증 = 외주창고 실물이 뒷받침하는 실행가능 수량"
                                                        : "진행대기 수량"}>
                                                    {col.proc === 256 ? "진행대기" : "실증"}
                                                </th>
                                                <th className={styles.subAmtHead} title="기록만 = 실물 없는 장부 대기(실행 불가)">기록만</th>
                                                <th className={styles.subAmtHead} title="미가격 = 단가 미비로 누적금액에서 제외된 수량">미가격</th>
                                                <th className={styles.subAmtHead} title="단독 = 이 공정 외주단가 × 수량">단독</th>
                                                <th className={styles.subAmtHead} title="누적 = 가공~이 공정 단가 합 × 수량">누적</th>
                                            </React.Fragment>
                                        ))}
                                        <th className={styles.subComplete}>실재고</th>
                                        <th className={styles.subAmtHead} title="불용창고 실재고(총계 포함)">불용</th>
                                        <th className={styles.subAmtHead} title="누적단가 미비로 재고금액에서 제외된 수량">미가격</th>
                                        <th className={styles.subAmtHead}>재고금액</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pivot.map((row, i) => (
                                        <tr
                                            key={`${row.model}-${row.powerCell}-${row.wanNo}`}
                                            className={`${styles.dataRow} ${i % 2 === 0 ? styles.rowEven : styles.rowOdd}`}
                                        >
                                            {row.isFirstOfModel && (
                                                <td className={styles.tdModel} rowSpan={row.modelRowSpan}>
                                                    {row.model}
                                                </td>
                                            )}
                                            {row.isFirstOfPc && (
                                                <td className={styles.tdPc} rowSpan={row.pcRowSpan}>
                                                    {row.powerCell}
                                                </td>
                                            )}
                                            <td className={styles.tdWan}>
                                                <div className={styles.wanNoLabel}>
                                                    {row.displayNo || row.wanNo}
                                                </div>
                                                {row.itemName && (
                                                    <div className={styles.wanNameLabel}>{row.itemName}</div>
                                                )}
                                            </td>
                                            <td className={styles.tdPart}>{row.ownPart || "-"}</td>
                                            {PROC_COLUMNS.map((col) => {
                                                const cell = row.procCells[col.proc];
                                                return (
                                                    <React.Fragment key={col.proc}>
                                                        {renderMetricCell(cell, col.proc, col.name, row.displayNo, row.wanNo, row.model)}
                                                    </React.Fragment>
                                                );
                                            })}
                                            {renderCompletedCell(row.model, row.powerCell, row.wanNo, row.displayNo)}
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
                anchor={anchorRect}
                loading={traceLoading}
                error={traceError}
                rows={traceRows}
                onClose={closeTrace}
            />
        </div>
    );
}

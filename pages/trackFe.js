"use client";
import React, { useEffect, useRef, useState } from "react";

const API_BASE =
    process.env.NEXT_PUBLIC_API_BASE || "http://172.18.100.155:8080";

// ===== 자동차 제조업 테마 =====
const THEME = {
    card: {
        baseBg: "#F8FAFB",
        doneBg: "#E8F5E9",
        progressBg: "#E8F4F8",
        border: "#D5DDE5",
        radius: 10,
        shadow: "0 2px 6px rgba(44, 62, 80, .08)",
    },
    text: {
        primary: "#2C3E50",
        secondary: "#5F6C7B",
        muted: "#95A5B8",
        accent: "#5B8C9F",
        success: "#2E7D32",
    },
    chip: {
        bg: "#F0F3F7",
        border: "#D0D7E1",
        text: "#2C3E50",
        goodBg: "#E8F5E9",
        goodBorder: "#81C784",
        goodText: "#2E7D32",
    },
    arrow: {
        color: "#1058a5",
        stroke: 3,
    },
    header: {
        bg: "#1F4040",
        border: "#2C5555",
        text: "#FFFFFF",
    },
    sidebar: {
        bg: "#1F4040",          // 어두운 청록색 배경
        border: "#1F4040",      // 더 어두운 청록색 테두리
        titleBg: "#1F4040",     // 타이틀 배경 (헤더와 동일)
        titleText: "#FFFFFF",   // 타이틀 텍스트 흰색
        cardBg: "#FFFFFF",
        cardSelectedBg: "#E3F2E8",
        cardBorder: "#D5DDE5",
        cardSelectedBorder: "#81C784",
    }
};

const CARD_W_BASE = 340;  // 420 → 340
const CARD_H_BASE = 95;  // 140 → 110
const GAP_BASE = 5;      // 12 → 10
const ARROW_W_BASE = 120; // 150 → 120

/* --------------------- 공용 fetch --------------------- */
async function postJson(path, body) {
    const res = await fetch(`${API_BASE}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`API ${res.status} ${res.statusText} ${text}`);
    }
    return res.json();
}

/* --------------------- 우측 컨테이너 폭 측정 훅 --------------------- */
function useContainerWidth() {
    const ref = useRef(null);
    const [width, setWidth] = useState(0);

    useEffect(() => {
        if (!ref.current) return;
        const el = ref.current;

        setWidth(el.clientWidth);

        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const w =
                    entry.contentBoxSize?.[0]?.inlineSize ??
                    entry.contentRect?.width ??
                    el.clientWidth;
                setWidth(Math.max(0, Math.floor(w)));
            }
        });
        ro.observe(el);

        const onResize = () => setWidth(el.clientWidth);
        window.addEventListener("resize", onResize);

        return () => {
            try {
                ro.disconnect();
            } catch {}
            window.removeEventListener("resize", onResize);
        };
    }, []);

    return [ref, width];
}

/* =======================================================
 * 메인 컴포넌트
 * ======================================================= */
export default function TrackV2Page() {
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    // ✅ 현재 시간 실시간 업데이트
    const [currentTime, setCurrentTime] = useState(new Date());

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(new Date());
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    // ✅ 고정값
    const month = (() => {
        const d = new Date();
        return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
    })();
    const factUnit = 3;

    const [plans, setPlans] = useState([]);

    const ROTATE_SEC = 5;  // 화면 전환 주기
    const RELOAD_SEC = 60; // 데이터 전체 새로고침 주기 (60초)

    const timerRef = useRef(null);
    const reloadTimerRef = useRef(null);
    const unmountedRef = useRef(false);

    const [pairIdx, setPairIdx] = useState(0);
    //const [selectedPair, setSelectedPair] = useState([null, null]);
    //const [summariesPair, setSummariesPair] = useState([[], []]);
    const [selectedPair, setSelectedPair] = useState([null]);
    const [summariesPair, setSummariesPair] = useState([[]]);
    const [loadingPlans, setLoadingPlans] = useState(false);
    const [loadingSummaryA, setLoadingSummaryA] = useState(false);
    //const [loadingSummaryB, setLoadingSummaryB] = useState(false);

    const [lastReloadTime, setLastReloadTime] = useState(new Date());

    const plansRef = useRef([]);
    const pairIdxRef = useRef(0);

    const [rightRef, rightWidth] = useContainerWidth();

    const fetchSummaryRows = async (item) => {
        if (!item) return [];
        const data = await postJson("/api/v2/proc/summary", {
            prodPlanSeq: item.prodPlanSeq || 0,
            modelSeq: item.modelSeq || 0,
            serialNo: item.serialNo || "",
            specSeq: item.specSeq || 0,
            factUnit: item.factUnit || factUnit || 0,
            workingEndDate: "",
        });
        const rows = Array.isArray(data) ? data : [];
        return rows.map((r, idx) => ({
            prodPlanSeq: r.prodPlanSeq ?? r.ProdPlanSeq ?? 0,
            prodPlanNo: r.prodPlanNo ?? r.ProdPlanNo ?? "",
            modelSeq: r.modelSeq ?? r.ModelSeq ?? 0,
            modelName: r.modelName ?? r.ModelName ?? "",
            serialNo: r.serialNo ?? r.SerialNo ?? "",
            rowBlock: r.rowBlock ?? r.RowBlock ?? 1,
            proc1: r.proc1 ?? r.Proc1 ?? "",
            work1: r.work1 ?? r.Work1 ?? "",
            proc2: r.proc2 ?? r.Proc2 ?? "",
            work2: r.work2 ?? r.Work2 ?? "",
            proc3: r.proc3 ?? r.Proc3 ?? "",
            work3: r.work3 ?? r.Work3 ?? "",
            proc4: r.proc4 ?? r.Proc4 ?? "",
            work4: r.work4 ?? r.Work4 ?? "",
            proc5: r.proc5 ?? r.Proc5 ?? "",
            work5: r.work5 ?? r.Work5 ?? "",
            key: `row_${idx}`,
        }));
    };

    const calcProgressFromRows = (rows) => {
        if (!rows || rows.length === 0) return 0;
        let total = 0;
        let done = 0;
        const check = (proc, work) => {
            if (!proc || !String(proc).trim()) return;
            total += 1;
            // 완료 또는 작업중(시간 있음)이면 진행으로 카운트
            if (work && (/완료/.test(String(work)) || /\d+시간/.test(String(work)))) {
                done += 1;
            }
        };
        rows.forEach((r) => {
            check(r.proc1, r.work1);
            check(r.proc2, r.work2);
            check(r.proc3, r.work3);
            check(r.proc4, r.work4);
            check(r.proc5, r.work5);
        });
        if (total === 0) return 0;
        return Math.round((done / total) * 100);
    };

    const precomputeProgress = async (list) => {
        const CONCURRENCY = 4;
        let idx = 0;
        const results = new Array(list.length);
        await Promise.all(
            Array.from({ length: CONCURRENCY }).map(async () => {
                while (idx < list.length) {
                    const myIdx = idx++;
                    const item = list[myIdx];
                    try {
                        const rows = await fetchSummaryRows(item);
                        const prog = calcProgressFromRows(rows);
                        results[myIdx] = prog;

                        setPlans((prev) =>
                            prev.map((p, i) => (i === myIdx ? { ...p, progress: prog } : p))
                        );
                        plansRef.current[myIdx] = {
                            ...plansRef.current[myIdx],
                            progress: prog,
                        };
                    } catch {
                        results[myIdx] = 0;
                    }
                }
            })
        );
        return results;
    };

    const loadPlans = async () => {
        try {
            setLoadingPlans(true);
            const data = await postJson("/api/v2/proc/plans", {
                prodPlanMonth: month,
                factUnit,
                modelSeq: 0,
                serialNo: "",
                specSeq: 0,
                prodPlanSeq: 0,
                workingEndDate: "",
            });

            const list = (Array.isArray(data) ? data : []).filter(
                (p) =>
                    !(p.modelName ?? p.ModelName ?? "")
                        .toString()
                        .toUpperCase()
                        .includes("COMMON")
            );

            const normalized = list.map((p, idx) => ({
                prodPlanSeq: p.prodPlanSeq ?? p.ProdPlanSeq ?? 0,
                prodPlanNo: p.prodPlanNo ?? p.ProdPlanNo ?? "",
                modelSeq: p.modelSeq ?? p.ModelSeq ?? 0,
                modelName: p.modelName ?? p.ModelName ?? "",
                serialNo: p.serialNo ?? p.SerialNo ?? "",
                recentWorkingDate: p.recentWorkingDate ?? p.RecentWorkingDate ?? "",
                factUnit: p.factUnit ?? p.FactUnit ?? factUnit,
                progress: null,
                rowKey: `${p.prodPlanSeq || p.ProdPlanSeq || "row"}_${idx}`,
            }));

            plansRef.current = normalized;
            setPlans(normalized);
            pairIdxRef.current = 0;
            setPairIdx(0);

            precomputeProgress(normalized).catch(() => {});

            return normalized;
        } catch (e) {
            console.error("좌측 목록 호출 실패:", e.message);
            return [];
        } finally {
            setLoadingPlans(false);
        }
    };

    const showPairAt = async (baseIdx) => {
        const list = plansRef.current;
        if (!list || list.length === 0) {
            setSelectedPair([null]);
            setSummariesPair([[]]);
            return;
        }
        const a = baseIdx % list.length;
        const itemA = list[a];

        setSelectedPair([itemA || null]);
        setSummariesPair([[]]);

        setLoadingSummaryA(true);

        try {
            const rowsA = await fetchSummaryRows(itemA);
            setSummariesPair([rowsA]);
        } catch (e) {
            console.error("우측 공정 호출 실패:", e.message);
        } finally {
            setLoadingSummaryA(false);
        }
    };

    const clearTimer = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    };

    const clearReloadTimer = () => {
        if (reloadTimerRef.current) {
            clearTimeout(reloadTimerRef.current);
            reloadTimerRef.current = null;
        }
    };

    const scheduleNext = () => {
        clearTimer();
        timerRef.current = setTimeout(async () => {
            if (unmountedRef.current) return;

            let list = plansRef.current;
            if (!list || list.length === 0) {
                list = await loadPlans();
                setLastReloadTime(new Date());
                if (list.length === 0) {
                    scheduleNext();
                    return;
                }
                pairIdxRef.current = 0;
                setPairIdx(0);
                await showPairAt(0);
                scheduleNext();
                return;
            }

            const nextBase = (pairIdxRef.current + 1) % list.length;
            if (nextBase <= pairIdxRef.current) {
                const newList = await loadPlans();
                setLastReloadTime(new Date());
                if (newList.length > 0) {
                    pairIdxRef.current = 0;
                    setPairIdx(0);
                    await showPairAt(0);
                }
                scheduleNext();
                return;
            }

            pairIdxRef.current = nextBase;
            setPairIdx(nextBase);
            await showPairAt(nextBase);
            scheduleNext();
        }, ROTATE_SEC * 1000);
    };

    const scheduleReload = () => {
        clearReloadTimer();
        reloadTimerRef.current = setTimeout(async () => {
            if (unmountedRef.current) return;

            console.log('자동 새로고침 실행');
            clearTimer();
            const list = await loadPlans();
            setLastReloadTime(new Date());
            if (list.length > 0) {
                pairIdxRef.current = 0;
                setPairIdx(0);
                await showPairAt(0);
            }
            scheduleNext();
            scheduleReload();
        }, RELOAD_SEC * 1000);
    };

    useEffect(() => {
        (async () => {
            const list = await loadPlans();
            setLastReloadTime(new Date());
            if (list.length > 0) await showPairAt(0);
            scheduleNext();
            scheduleReload();
        })();
        return () => {
            unmountedRef.current = true;
            clearTimer();
            clearReloadTimer();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onClickRow = async (idx) => {
        pairIdxRef.current = idx;
        setPairIdx(idx);
        clearTimer();
        clearReloadTimer();
        await showPairAt(idx);
        scheduleNext();
        scheduleReload();
    };

    const LEFT_PCT = 13;

    const isDoneText = (txt) => typeof txt === "string" && /완료/.test(txt);

    const extractDate = (text) => {
        if (!text) return null;
        const s = String(text);
        let m = s.match(/\(?\b(\d{4})(\d{2})(\d{2})\b\)?/);
        if (m) return `${m[1]}${m[2]}${m[3]}`;
        m = s.match(/\(?\b(\d{4})-(\d{2})-(\d{2})\b\)?/);
        if (m) return `${m[1]}${m[2]}${m[3]}`;
        return null;
    };

    const getMinMaxDate = (rows) => {
        if (!Array.isArray(rows) || rows.length === 0) return null;

        const vals = [];
        const push = (w) => {
            const ymd = extractDate(w);
            if (!ymd) return;
            const n = Number(ymd);
            if (!Number.isNaN(n)) vals.push(n);
        };

        for (const r of rows) {
            push(r?.work1);
            push(r?.work2);
            push(r?.work3);
            push(r?.work4);
            push(r?.work5);
        }

        if (vals.length === 0) return null;

        vals.sort((a, b) => a - b);
        const toStr = (n) => String(n).padStart(8, "0");
        return { min: toStr(vals[0]), max: toStr(vals[vals.length - 1]) };
    };

    const renderCard = (proc, work, idx) => {
        const hasProc = !!(proc && String(proc).trim());
        const hasTime = !!(work && String(work).trim());
        const isDone = isDoneText(work);

        // "미완 / 시간 분" 패턴 체크 (숫자가 없는 경우)
        const isEmptyTime = /미완\s*\/\s*시간\s*분\s*\(/.test(String(work));

        const isTime =
            hasTime &&
            /\d+시간/.test(String(work)) &&  // 숫자시간이 있어야 함
            !isEmptyTime;  // "시간 분" 패턴은 제외

        let bg = THEME.card.baseBg;
        let borderColor = THEME.card.border;
        let borderWidth = 2;

        if (isDone) {
            bg = "#C8E6C9";  // 더 진한 초록
            borderColor = '#1F4040';  // 더 진한 초록 테두리
            borderWidth = 3;
        } else if (isTime) {
            bg = "#E8F4ED";  // 자연스러운 블루
            borderColor = '#1F4040';  // 미디엄 블루 테두리
            borderWidth = 3;
        }

        return (
            <div
                key={idx}
                style={{
                    width: CARD_W_BASE,
                    height: CARD_H_BASE,
                    background: bg,
                    borderRadius: THEME.card.radius,
                    border: `${borderWidth}px solid ${borderColor}`,
                    display: "flex",
                    flexDirection: "column",  // ← row에서 다시 column으로
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "10px 12px",
                    textAlign: "center",
                    boxShadow: isDone || isTime ? "0 4px 12px rgba(0,0,0,0.15)" : THEME.card.shadow,
                    transition: 'all 0.2s ease',
                    gap: 6,
                }}
            >
                {/* 상단: 공정명 (제한 없이 전체 표시) */}
                <div
                    style={{
                        fontWeight: hasProc ? 800 : 500,
                        fontSize: 25,
                        color: hasProc ? THEME.text.primary : THEME.text.muted,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        letterSpacing: '-0.3px',
                        width: "100%",  // ← maxWidth 대신 100%
                    }}
                    title={proc}
                >
                    {hasProc ? proc : ""}
                </div>

                {/* 하단: 상태 + 시간 (같은 줄) */}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        justifyContent: "center",
                    }}
                >
                    {/* 상태 */}
                    <div
                        style={{
                            fontSize: 20,
                            fontWeight: 800,
                            color: isDone ? THEME.text.success : (isTime ? "#1976D2" : THEME.text.muted),
                            whiteSpace: "nowrap",
                        }}
                    >
                        {isDone ? "완료" : (isTime ? "작업중" : (hasProc ? "미진행" : ""))}
                    </div>

                    {/* 시간 정보 */}
                    {hasTime && (
                        <div
                            style={{
                                fontSize: 20,
                                fontWeight: 600,
                                color: "#080b0c",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                maxWidth: "200px",  // ← 시간 정보만 제한
                            }}
                            title={work}
                        >
                            {work}
                        </div>
                    )}
                </div>
            </div>
        );
    };

    const renderArrow = (k) => (
        <div
            key={`a_${k}`}
            style={{
                width: ARROW_W_BASE,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
            }}
        >
            <svg
                width="40"
                height="32"
                viewBox="0 0 40 32"
                style={{ filter: "drop-shadow(0 2px 4px rgba(0,0,0,.1))" }}
            >
                <path
                    d="M4 16h28M28 10l6 6-6 6"
                    fill="none"
                    stroke={THEME.arrow.color}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </svg>
        </div>
    );

    const ROW_BASE_WIDTH = 5 * CARD_W_BASE + 4 * ARROW_W_BASE + 8 * GAP_BASE;

    const renderSummaryRows = (rows) => {
        const grouped = rows.reduce((acc, r) => {
            const rb = r.rowBlock || 1;
            (acc[rb] ||= []).push(r);
            return acc;
        }, {});
        const keys = Object.keys(grouped).sort((a, b) => +a - +b);
        if (keys.length === 0)
            return <div style={{ color: THEME.text.muted, fontSize: 16, textAlign: 'center', padding: '30px' }}>표시할 공정 데이터가 없습니다.</div>;

        return keys.flatMap((rb) =>
            grouped[rb].map((row, i) => {
                const scale =
                    rightWidth > 0 ? Math.min(1, rightWidth / ROW_BASE_WIDTH) : 1;

                return (
                    <div
                        key={`wrap_${rb}_${i}`}
                        style={{
                            display: "flex",
                            justifyContent: "center",
                            marginBottom: 16,
                            overflow: "visible",
                        }}
                    >
                        <div
                            style={{
                                width: ROW_BASE_WIDTH,
                                transform: `scale(${scale})`,
                                transformOrigin: "top center",
                                display: "flex",
                                gap: GAP_BASE,
                                alignItems: "stretch",
                                justifyContent: "center",
                            }}
                        >
                            {renderCard(row.proc1, row.work1, 1)}
                            {renderArrow(1)}
                            {renderCard(row.proc2, row.work2, 2)}
                            {renderArrow(2)}
                            {renderCard(row.proc3, row.work3, 3)}
                            {renderArrow(3)}
                            {renderCard(row.proc4, row.work4, 4)}
                            {renderArrow(4)}
                            {renderCard(row.proc5, row.work5, 5)}
                        </div>
                    </div>
                );
            })
        );
    };

    const fmtYmd = (s) => {
        if (!s) return "";
        const m = String(s).replace(/\D/g, "");
        if (m.length !== 8) return String(s);
        return `${m.slice(0, 4)}-${m.slice(4, 6)}-${m.slice(6, 8)}`;
    };

    const renderTopTitle = (item, rows) => {
        if (!item) return null;
        const latest =
            plansRef.current.find((p) => p.prodPlanSeq === item.prodPlanSeq) || item;
        const prog = latest.progress;

        const mm = getMinMaxDate(rows);
        const tact = mm ? `${fmtYmd(mm.min)} ~ ${fmtYmd(mm.max)}` : "";

        // ✅ 총 공수 계산 추가
        const calculateTotalHours = (rows) => {
            let totalHours = 0;

            const extractHours = (work) => {
                if (!work) return 0;
                const str = String(work);

                // "330시간 20분" 패턴 추출
                const hourMatch = str.match(/(\d+)시간/);
                const minMatch = str.match(/(\d+)분/);

                const hours = hourMatch ? parseInt(hourMatch[1]) : 0;
                const mins = minMatch ? parseInt(minMatch[1]) : 0;

                return hours + (mins / 60);
            };

            rows.forEach(r => {
                totalHours += extractHours(r?.work1);
                totalHours += extractHours(r?.work2);
                totalHours += extractHours(r?.work3);
                totalHours += extractHours(r?.work4);
                totalHours += extractHours(r?.work5);
            });

            return totalHours;
        };

        const totalHours = calculateTotalHours(rows);

        return (
            <div
                style={{
                    padding: "10px 24px",
                    background: "#1F4040",
                    borderRadius: 12,
                    border: "2px solid #B3D9E8",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                    marginBottom: 20,
                }}
            >
                <div
                    style={{
                        display: "flex",
                        gap: 16,
                        alignItems: "stretch",
                        justifyContent: "left",
                        flexWrap: "wrap",
                    }}
                >
                    {/* 모델명 / 호기 박스 */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: "10px 24px",
                        background: "#FFFFFF",
                        borderRadius: 10,
                        border: "3px solid #4A7D7D",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
                    }}>
                        <div style={{ fontSize: 34, fontWeight: 900, color: "#050909", letterSpacing: '-0.5px' }}>
                            {latest.modelName || latest.modelSeq}
                        </div>
                        <div style={{ fontSize: 34, fontWeight: 900, opacity: 0.5, color: "#3A6B6B" }}>/</div>
                        <div style={{ fontSize: 34, fontWeight: 900, color: "#050909", letterSpacing: '-0.5px' }}>
                            {latest.serialNo}
                        </div>
                    </div>

                    {/* 진행률 박스 */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            padding: "10px 24px",
                            borderRadius: 10,
                            fontWeight: 900,
                            fontSize: 32,
                            lineHeight: 1,
                            color: "#125115",
                            background: "#FFFFFF",
                            border: "3px solid #81C784",
                            letterSpacing: '-0.3px',
                            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
                        }}
                        title={`진행률 ${prog}%`}
                    >
                        진행률 {prog ?? 0}%
                    </div>

                    {/* ✅ 총 공수 박스 추가 */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            padding: "10px 24px",
                            borderRadius: 10,
                            fontWeight: 900,
                            fontSize: 32,
                            lineHeight: 1,
                            color: "#080b0c",
                            background: "#FFFFFF",
                            border: "3px solid #4A7D7D",
                            letterSpacing: '-0.3px',
                            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
                        }}
                        title={`총 공수 ${totalHours.toFixed(1)}h`}
                    >
                        총 공수 {totalHours.toFixed(1)}h
                    </div>

                    {/* 생산 기간 박스 */}
                    {tact && (
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                padding: "16px 24px",
                                fontSize: 32,
                                fontWeight: 900,
                                color: "#3c536c",
                                background: "#FFFFFF",
                                borderRadius: 10,
                                border: "3px solid #81C784",
                                letterSpacing: '-0.3px',
                                boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
                            }}
                        >
                            생산 기간 : {tact}
                        </div>
                    )}
                </div>
            </div>
        );
    };

    const isHighlighted = (idx) => {
        //const a = pairIdxRef.current;
        //const b = (pairIdxRef.current + 1) % (plansRef.current.length || 1);
        //return idx === a || idx === b;
        return idx === pairIdxRef.current;
    };

    /* --------------------- 카드형 사이드바 아이템 렌더 --------------------- */
    const renderSidebarCard = (p, idx) => {
        const sel = isHighlighted(idx);
        const prog = p.progress;
        const isComplete = prog === 100;
        const isProducing = prog > 0 && prog < 100;
        const isNotStarted = prog === 0 || prog == null;

        let statusText = "";
        let statusColor = "";
        let statusBg = "";
        let statusBorder = "";
        let cardBg = THEME.sidebar.cardBg;

        if (isComplete) {
            statusText = "생산완료";
            statusColor = "#2E7D32";
            statusBg = "#C8E6C9";
            statusBorder = "#81C784";
            cardBg = "#F1F8F4";
        } else if (isProducing) {
            statusText = "생산중";
            statusColor = "#0d1319";  // 더 진한 블루
            statusBg = "#C8E6C9";     // 자연스러운 블루
            statusBorder = "#2E7D32";  // 미디엄 블루
            cardBg = "#E3F2FD";       // 연한 블루
        } else {
            statusText = "대기";
            statusColor = "#616161";
            statusBg = "#E0E0E0";
            statusBorder = "#BDBDBD";
            cardBg = "#FAFAFA";
        }

        return (
            <div
                key={p.rowKey}
                onClick={() => onClickRow(idx)}
                style={{
                    margin: "6px 7px",
                    padding: "10px 11px",
                    cursor: "pointer",
                    background: sel ? THEME.sidebar.cardSelectedBg : cardBg,
                    borderRadius: 8,
                    border: `2px solid ${sel ? THEME.sidebar.cardSelectedBorder : THEME.sidebar.cardBorder}`,
                    boxShadow: sel ? "0 2px 6px rgba(129, 199, 132, 0.2)" : "0 1px 3px rgba(0,0,0,0.06)",
                    transition: 'all 0.2s ease',
                    position: 'relative',
                }}
                onMouseEnter={(e) => {
                    if (!sel) {
                        e.currentTarget.style.transform = "translateY(-1px)";
                        e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.1)";
                    }
                }}
                onMouseLeave={(e) => {
                    if (!sel) {
                        e.currentTarget.style.transform = "translateY(0)";
                        e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.06)";
                    }
                }}
            >


                <div style={{
                    fontSize: 30,
                    fontWeight: 900,
                    color: THEME.text.primary,
                    marginBottom: 3,
                    letterSpacing: '-0.3px',
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                }}>
                    {p.modelName || "-"}
                </div>

                {/* 호기번호 + 상태 버튼 (같은 줄) */}
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 3,
                }}>
                    <div>
                        <div style={{
                            fontSize: 30,
                            fontWeight: 900,
                            color: THEME.text.primary,
                            letterSpacing: '-0.2px',
                        }}>
                            {p.serialNo || "-"}
                        </div>
                    </div>

                    {/* 상태 버튼 */}
                    <div style={{
                        padding: '4px 8px',
                        borderRadius: 4,
                        background: statusBg,
                        border: `1.5px solid ${statusBorder}`,
                        fontSize: 20,
                        fontWeight: 800,
                        color: statusColor,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 2,
                        whiteSpace: 'nowrap',
                    }}>
                        {isComplete && <span style={{ fontSize: 8 }}>✓</span>}
                        <span>{statusText}</span>
                    </div>
                </div>

                {/* 진행률 바 */}
                <div>
                    <div style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: THEME.text.secondary,
                        marginBottom: 4,
                    }}>
                        진행률: {prog ?? 0}%
                    </div>
                    <div style={{
                        width: '100%',
                        height: 6,
                        background: '#E8EDF2',
                        borderRadius: 3,
                        overflow: 'hidden',
                    }}>
                        <div style={{
                            width: `${prog ?? 0}%`,
                            height: '100%',
                            background: isComplete
                                ? 'linear-gradient(90deg, #66BB6A 0%, #81C784 100%)'
                                : isProducing
                                    ? 'linear-gradient(90deg, #42A5F5 0%, #64B5F6 100%)'
                                    : '#BDBDBD',
                            transition: 'width 0.3s ease',
                        }} />
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: '#F5F7FA' }}>
            {/* 상단 바 */}
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "14px 24px",
                    background: THEME.header.bg,
                    borderBottom: `2px solid ${THEME.header.border}`,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                }}
            >
                {/* 좌측: 타이틀 + 진행중 뱃지 */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <h1 style={{
                        fontSize: 45,
                        margin: 10,
                        fontWeight: 1000,
                        color: "#FFFFFF",
                        letterSpacing: '-0.5px',
                    }}>
                        ✨ 호기별 공정진행 현황
                    </h1>

                    {/* 진행 중인 제품 수 뱃지 */}
                    <div
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '6px 14px',
                            background: 'rgba(255, 255, 255, 0.25)',
                            border: '2px solid rgba(255, 255, 255, 0.4)',
                            borderRadius: 8,
                            fontSize: 25,
                            fontWeight: 800,
                            color: '#FFFFFF',
                        }}
                    >
                        진행 중 {plans.length}건
                    </div>
                </div>

                {/* 우측: 자동 순환 정보 + 마지막 갱신 시간 */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 24,
                }}>
                    {/* 자동 순환 정보 */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '8px 16px',
                        background: 'rgba(255, 255, 255, 0.15)',
                        borderRadius: 8,
                        border: '1.5px solid rgba(255, 255, 255, 0.3)',
                    }}>
                        <div style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: '#4CAF50',
                            boxShadow: '0 0 10px #4CAF50',
                            animation: 'pulse 2s infinite',
                        }} />
                        <div style={{
                            fontSize: 15,
                            color: "rgba(255, 255, 255, 0.9)",
                            fontWeight: 700,
                        }}>
                            자동 순환 {ROTATE_SEC}초 /{" "}
                            {plans.length > 0
                                ? `${(pairIdxRef.current % plans.length) + 1} / ${plans.length}`
                                : "대기중"}

                        </div>
                    </div>

                    {/* 마지막 갱신 시간 */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 16px',
                        background: 'rgba(255, 255, 255, 0.1)',
                        borderRadius: 8,
                    }}>
                        <span style={{
                            fontSize: 14,
                            color: "rgba(255, 255, 255, 0.8)",
                            fontWeight: 600,
                        }}>
                            마지막 갱신
                        </span>
                        <span style={{
                            fontSize: 15,
                            fontWeight: 700,
                            color: "#FFFFFF",
                            fontFamily: 'monospace',
                            letterSpacing: '0.5px',
                        }}>
                            {lastReloadTime.toLocaleTimeString('ko-KR', {
                                hour12: false,
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit'
                            })}
                        </span>
                    </div>

                    {/* 현재 시간 */}
                    <div style={{
                        fontSize: 40,
                        fontWeight: 800,
                        color: "#FFFFFF",
                        fontFamily: 'monospace',
                        letterSpacing: '1px',
                        padding: '8px 16px',
                        background: 'rgba(255, 255, 255, 0.1)',
                        borderRadius: 8,
                    }}>
                        {currentTime.toLocaleTimeString('ko-KR', {
                            hour12: false,
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                        })}
                    </div>
                </div>
            </div>

            {/* 본문 */}
            <div style={{ flex: 1, display: "flex", height: "calc(100vh - 60px)" }}>
                {/* 좌측 카드형 사이드바 */}
                <div
                    style={{
                        width: `${LEFT_PCT}%`,
                        minWidth: 260,
                        borderRight: `2px solid ${THEME.sidebar.border}`,
                        background: THEME.sidebar.bg,
                        overflowY: "auto",
                    }}
                >


                    {plans.map((p, idx) => renderSidebarCard(p, idx))}

                    {plans.length === 0 && !loadingPlans && (
                        <div style={{
                            padding: 20,
                            fontSize: 19,
                            color: THEME.text.muted,
                            textAlign: 'center',
                            fontWeight: 600,
                        }}>
                            조회 후 표시됩니다.
                        </div>
                    )}
                </div>

                {/* 우측(스케일링 컨테이너) */}
                <div ref={rightRef} style={{ flex: 1, overflow: "auto", padding: "15px 20px", background: '#F0F4F8' }}>
                    {!mounted ? (
                        <div style={{ padding: 20, color: THEME.text.muted, fontSize: 15 }}>초기화 중…</div>
                    ) : (
                        <>
                            <div style={{ marginBottom: 28 }}>
                                {renderTopTitle(selectedPair[0], summariesPair[0])}
                                {loadingSummaryA && <div style={{ color: THEME.text.muted, fontSize: 16, padding: '16px', textAlign: 'center' }}>공정 불러오는 중...</div>}
                                {!loadingSummaryA && renderSummaryRows(summariesPair[0] || [])}
                            </div>

                        </>
                    )}
                </div>
            </div>

            <style jsx>{`
                @keyframes pulse {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0.5; }
                }
            `}</style>
        </div>
    );
}
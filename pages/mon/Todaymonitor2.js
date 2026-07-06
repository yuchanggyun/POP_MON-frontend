'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PROC_MAP, transformApiData, parseCard, extractWorkers } from './Procmappingutils';
import { StatBadge } from '../../component';
import {
    COLORS as DESIGN_COLORS,
    PROC_COLORS,
    PROC_ACCENT_COLORS,
    SPACING,
    RADIUS,
    LAYOUT
} from '../../styles/design-tokens';

const REFRESH_MS = LAYOUT.refreshMs;

// 레이아웃 구조 정의 - key 기반 매핑
const LAYOUT_SECTIONS = [
    {
        keys: ['PROC_5'],
        title: '메인조립',
        icon: '🏭',
        gridArea: '1 / 1 / 3 / 7',
        cardCols: 6,
        cardRows: 2
    },
    {
        keys: ['PROC_6'],
        title: '샤시탑재',
        icon: '📦',
        gridArea: '1 / 7 / 3 / 8',
        cardCols: 1,
        cardRows: 2
    },
    {
        keys: ['PROC_4'],
        title: '샤시개조',
        icon: '🛠️',
        gridArea: '1 / 8 / 2 / 10',
        cardCols: 2,
        cardRows: 1
    },
    {
        keys: ['PROC_2'],
        title: '코어펌프조립',
        icon: '⚙️',
        gridArea: '3 / 1 / 6 / 2',
        cardCols: 1,
        cardRows: 3
    },
    {
        keys: ['PROC_1'],
        title: '드라이브유닛조립',
        icon: '🔧',
        gridArea: '3 / 2 / 6 / 4',
        cardCols: 2,
        cardRows: 3
    },
    {
        keys: ['PROC_3'],
        title: '레그조립',
        icon: '🔩',
        gridArea: '3 / 4 / 6 / 6',
        cardCols: 2,
        cardRows: 3
    },
    {
        keys: ['PROC_7', 'PROC_8'],
        title: '기타공정',
        icon: '📦',
        gridArea: '3 / 6 / 6 / 8',
        cardCols: 2,
        cardRows: 3
    },
    {
        keys: ['PROC_10'],
        title: '액세서리',
        icon: '✨',
        gridArea: '2 / 8 / 3 / 10',
        cardCols: 2,
        cardRows: 1
    },
    {
        keys: ['PROC_9'],
        title: '시험',
        icon: '🔬',
        gridArea: '3 / 8 / 4 / 10',
        cardCols: 2,
        cardRows: 1
    },
    {
        keys: ['PROC_11'],
        title: '완성검사',
        icon: '✓',
        gridArea: '4 / 8 / 5 / 10',
        cardCols: 2,
        cardRows: 1
    },
    {
        keys: ['PROC_12'],
        title: '확인검사',
        icon: '🔄',
        gridArea: '5 / 8 / 6 / 10',
        cardCols: 2,
        cardRows: 1
    },
];

export default function TodayMonitor() {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [isPaused, setIsPaused] = useState(false);
    const [error, setError] = useState(null);
    const [isUpdating, setIsUpdating] = useState(false);

    const timerRef = useRef(null);
    const runningRef = useRef(false);
    const abortRef = useRef(null);

    const clearTimer = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    };

    const scheduleNext = (delay = REFRESH_MS) => {
        clearTimer();
        timerRef.current = setTimeout(async () => {
            if (!document.hidden && navigator.onLine) {
                await load();
            }
            scheduleNext();
        }, delay);
    };

    async function load() {
        if (runningRef.current) return;
        runningRef.current = true;

        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        if (rows.length > 0) setIsUpdating(true);
        else setLoading(true);

        try {
            const r = await fetch('/api/today-grid?factUnit=2', {
                cache: 'no-store',
                signal: controller.signal,
            });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const j = await r.json();

            const rawRows = Array.isArray(j) ? j : (Array.isArray(j?.data) ? j.data : []);
            const mappedRows = transformApiData(rawRows);

            setRows(mappedRows);
            setLastUpdated(new Date());
            setError(null);
        } catch (e) {
            if (e.name !== 'AbortError') {
                setError('데이터 로딩 실패');
                console.warn('load failed', e);
            }
        } finally {
            setLoading(false);
            setIsUpdating(false);
            runningRef.current = false;
        }
    }

    useEffect(() => {
        (async () => {
            await load();
            scheduleNext();
        })();

        const onVis = async () => {
            const paused = document.hidden || !navigator.onLine;
            setIsPaused(paused);
            if (!paused) {
                await load();
                scheduleNext();
            } else {
                clearTimer();
            }
        };
        document.addEventListener('visibilitychange', onVis);

        const onOnline = onVis;
        const onOffline = onVis;
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);

        return () => {
            document.removeEventListener('visibilitychange', onVis);
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
            clearTimer();
            if (abortRef.current) abortRef.current.abort();
        };
    }, []);

    const lastText = lastUpdated
        ? new Intl.DateTimeFormat('ko-KR', {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        }).format(lastUpdated)
        : '-';

    // 통계 계산
    const stats = useMemo(() => {
        const workerNames = new Set();
        let totalHours = 0;
        let activeProcs = 0;

        rows.forEach(r => {
            PROC_MAP.forEach(p => {
                const raw = r?.[p.key];
                if (!raw) return;

                const parsed = parseCard(raw);
                if (parsed) {
                    activeProcs++;
                    const currentWorkers = extractWorkers(raw);
                    currentWorkers.forEach(name => workerNames.add(name));

                    const h = parseFloat(parsed.hours);
                    if (!isNaN(h)) {
                        totalHours += h;
                    }
                }
            });
        });

        return {
            totalWorkers: workerNames.size,
            totalHours,
            activeProcs,
        };
    }, [rows]);

    // 각 섹션별 카드 데이터 생성
    const sectionData = useMemo(() => {
        return LAYOUT_SECTIONS.map((section, sectionIdx) => {
            const cards = [];

            // section.keys에 있는 모든 key들에서 카드 수집
            section.keys.forEach(procKey => {
                rows.forEach((r, ri) => {
                    const raw = r?.[procKey];
                    const parsed = parseCard(raw);
                    if (parsed && parsed.lineCount >= 1) {
                        cards.push({
                            rowIndex: ri,
                            procKey: procKey,
                            raw,
                            parsed,
                            workerNames: extractWorkers(raw),
                        });
                    }
                });
            });

            return {
                ...section,
                cards,
                color: PROC_COLORS[sectionIdx % PROC_COLORS.length],
                accentColor: PROC_ACCENT_COLORS[sectionIdx % PROC_ACCENT_COLORS.length],
            };
        });
    }, [rows]);

    return (
        <div style={{
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            background: DESIGN_COLORS.background.main
        }}>
            {/* 상단 헤더 */}
            <header style={{
                padding: `${SPACING.sm + 2}px ${SPACING.lg}px`,
                background: '#2B3740',
                borderBottom: '2px solid #1E2933',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: SPACING.md,
                }}>
                    <span style={{ fontSize: 18, color: DESIGN_COLORS.text.muted }} aria-hidden="true">⚙️</span>
                    <h1 style={{
                        margin: 0,
                        fontWeight: 700,
                        color: '#ECF0F1',
                        fontSize: 16,
                        letterSpacing: '-0.3px',
                    }}>
                        CP 조립 라인
                    </h1>
                </div>

                <time style={{
                    fontSize: 11,
                    color: '#7F8FA0',
                    fontWeight: 600,
                    fontFamily: 'monospace'
                }} aria-label={`보고일: ${lastText}`}>
                    보고일 | {lastText}
                </time>
            </header>

            {/* 통계 바 */}
            <nav style={{
                padding: `${SPACING.sm}px ${SPACING.lg}px`,
                background: '#2B3740',
                borderBottom: '1px solid #1E2933',
                display: 'flex',
                gap: SPACING.sm + 2,
            }} role="group" aria-label="통계 정보">
                <StatBox
                    icon="⚙️"
                    label="활성 공정"
                    value={`${stats.activeProcs}개`}
                    color="#FF8C42"
                />
                <StatBox
                    icon="⏱"
                    label="가동률"
                    value={`${stats.totalHours.toFixed(1)}h`}
                    color="#42D9FF"
                />
                <StatBox
                    icon="👷"
                    label="총 작업자"
                    value={`${stats.totalWorkers}명`}
                    color="#FF5252"
                />
            </nav>

            {/* 메인 그리드 영역 */}
            <main style={{
                flex: 1,
                overflow: 'auto',
                padding: SPACING.sm,
                background: DESIGN_COLORS.background.main,
            }} role="main">
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(9, 1fr)',
                    gridTemplateRows: 'auto',
                    gap: SPACING.sm,
                    height: '100%',
                }} role="grid">
                    {sectionData.map((section, idx) => (
                        <ProcessSection key={`section_${idx}`} section={section} />
                    ))}
                </div>

                {/* 빈 상태 */}
                {!loading && rows.length === 0 && (
                    <div style={{
                        textAlign: 'center',
                        padding: '60px 20px',
                        color: DESIGN_COLORS.text.muted,
                        fontSize: 15,
                        fontWeight: 600,
                    }} role="status" aria-label="데이터 없음">
                        📋 표시할 작업 데이터가 없습니다
                    </div>
                )}
            </main>

            <style jsx global>{`
                * { box-sizing: border-box; }

                div::-webkit-scrollbar {
                    width: 8px;
                    height: 8px;
                }
                div::-webkit-scrollbar-track {
                    background: #E5E9ED;
                }
                div::-webkit-scrollbar-thumb {
                    background: #B0BEC5;
                    border-radius: 4px;
                }
                div::-webkit-scrollbar-thumb:hover {
                    background: #90A4AE;
                }
            `}</style>
        </div>
    );
}

// 통계 박스 컴포넌트
function StatBox({ icon, label, value, color }) {
    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: SPACING.sm,
            padding: `${SPACING.xs + 2}px ${SPACING.md + 2}px`,
            background: '#34424E',
            borderRadius: RADIUS.md,
            border: '1px solid #1E2933',
        }} role="status" aria-label={`${label}: ${value}`}>
            <span style={{ fontSize: 16, color }} aria-hidden="true">{icon}</span>
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: SPACING.sm,
            }}>
                <span style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: '#ECF0F1',
                }}>
                    {label}
                </span>
                <span style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: color,
                }}>
                    {value}
                </span>
            </div>
        </div>
    );
}

// 공정 섹션 컴포넌트
function ProcessSection({ section }) {
    const { title, icon, gridArea, cardCols, cardRows, cards, color, accentColor, keys } = section;

    return (
        <section style={{
            gridArea: gridArea,
            display: 'flex',
            flexDirection: 'column',
            background: DESIGN_COLORS.background.card,
            border: `2px solid ${accentColor}`,
            borderRadius: RADIUS.lg,
            overflow: 'hidden',
        }} aria-labelledby={`section-${title}`}>
            {/* 헤더 */}
            <div style={{
                padding: `${SPACING.sm}px ${SPACING.md}px`,
                background: color,
                borderBottom: `2px solid ${accentColor}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: SPACING.xs + 2,
                }}>
                    <span style={{ fontSize: 16 }} aria-hidden="true">{icon}</span>
                    <span id={`section-${title}`} style={{
                        fontWeight: 700,
                        fontSize: 13,
                        color: DESIGN_COLORS.text.primary,
                        letterSpacing: '-0.3px',
                    }}>
                        {title}
                    </span>
                </div>
                <span style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: DESIGN_COLORS.text.secondary,
                }} aria-label={`${cards.length}건의 작업`}>
                    {cards.length}건
                </span>
            </div>

            {/* 카드 그리드 */}
            <div style={{
                flex: 1,
                padding: SPACING.xs + 2,
                display: 'grid',
                gridTemplateColumns: `repeat(${cardCols}, 1fr)`,
                gridTemplateRows: `repeat(${cardRows}, 1fr)`,
                gap: SPACING.xs + 2,
                overflow: 'auto',
            }} role="list">
                {cards.map((card, idx) => (
                    <ProcCard
                        key={`${card.procKey}_${card.rowIndex}`}
                        card={card}
                        color={color}
                        accentColor={accentColor}
                    />
                ))}

                {/* 빈 카드 슬롯 표시 */}
                {Array.from({ length: Math.max(0, cardCols * cardRows - cards.length) }).map((_, idx) => (
                    <div
                        key={`empty_${idx}`}
                        style={{
                            background: DESIGN_COLORS.background.main,
                            border: '2px dashed #D5DDE5',
                            borderRadius: RADIUS.md,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            minHeight: 80,
                        }}
                        aria-hidden="true"
                    >
                        <span style={{ color: DESIGN_COLORS.text.muted, fontSize: 11 }}>대기</span>
                    </div>
                ))}
            </div>
        </section>
    );
}

// 공정 카드 컴포넌트
function ProcCard({ card, color, accentColor }) {
    return (
        <article style={{
            background: color,
            border: `2px solid ${accentColor}`,
            borderRadius: RADIUS.md,
            padding: SPACING.sm + 2,
            transition: 'all 0.2s ease',
            cursor: 'pointer',
            minHeight: 80,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
        }}
             className="procCard"
             role="listitem"
             aria-label={`${card.parsed.model} 작업`}
        >
            {/* 모델명 */}
            <div style={{
                fontSize: 12,
                fontWeight: 700,
                color: DESIGN_COLORS.text.primary,
                marginBottom: SPACING.xs,
                lineHeight: 1.2,
            }}>
                {card.parsed.model}
            </div>

            {/* 작업번호 */}
            <div style={{
                fontSize: 10,
                fontWeight: 600,
                color: DESIGN_COLORS.text.secondary,
                marginBottom: SPACING.xs + 2,
            }}>
                {card.parsed.workNumber}
            </div>

            {/* 통계 */}
            <div style={{
                display: 'flex',
                gap: SPACING.sm,
                marginBottom: SPACING.xs + 2,
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                }}>
                    <span style={{ fontSize: 11, color: accentColor }} aria-hidden="true">👷</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: DESIGN_COLORS.text.primary }} aria-label={`작업인원 ${card.parsed.workers}명`}>
                        {card.parsed.workers}
                    </span>
                </div>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                }}>
                    <span style={{ fontSize: 11, color: accentColor }} aria-hidden="true">⏱</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: DESIGN_COLORS.text.primary }} aria-label={`투입공수 ${card.parsed.hours}시간`}>
                        {card.parsed.hours}h
                    </span>
                </div>
            </div>

            {/* 작업자 이름 */}
            {card.workerNames && card.workerNames.length > 0 && (
                <div style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 3,
                }}>
                    {card.workerNames.map((name, idx) => (
                        <span
                            key={idx}
                            style={{
                                padding: '1px 5px',
                                borderRadius: 3,
                                background: `${accentColor}20`,
                                border: `1px solid ${accentColor}40`,
                                fontSize: 9,
                                fontWeight: 600,
                                color: DESIGN_COLORS.text.primary,
                            }}
                        >
                            {name}
                        </span>
                    ))}
                </div>
            )}
        </article>
    );
}
'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PROC_MAP, transformApiData, parseCard, extractWorkers } from './Procmappingutils';
import { StatBadge, StatusIndicator, ErrorAlert } from '../../component';
import {
    COLORS as DESIGN_COLORS,
    PROC_COLORS,
    PROC_ACCENT_COLORS,
    STAT_COLORS,
    SPACING,
    LAYOUT
} from '../../styles/design-tokens';

const GAP = SPACING.sm;
const ROW_H = 220;
const PADDING_H = SPACING.sm;
const REFRESH_MS = LAYOUT.refreshMs;

export default function LiveMonitor() {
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
            const r = await fetch('/api/live-grid?factUnit=2', {
                cache: 'no-store',
                signal: controller.signal,
            });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const j = await r.json();

            // API는 row 배열을 반환함 (각 row는 컬럼들의 객체)
            const rawRows = Array.isArray(j) ? j : (Array.isArray(j?.data) ? j.data : []);

            // 각 row의 컬럼 값을 보고 공정별로 재매핑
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

    const gridColsStyle = useMemo(
        () => ({ gridTemplateColumns: `repeat(${PROC_MAP.length}, 1fr)` }),
        []
    );

    const lastText = lastUpdated
        ? new Intl.DateTimeFormat('ko-KR', {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        }).format(lastUpdated)
        : '-';

    const stats = useMemo(() => {
        let totalWorkers = 0;
        let totalHours = 0;
        let activeProcs = 0;

        rows.forEach(r => {
            PROC_MAP.forEach(p => {
                const raw = r?.[p.key];
                const parsed = parseCard(raw);
                if (parsed) {
                    activeProcs++;
                    const w = parseInt(parsed.workers);
                    const h = parseFloat(parsed.hours);
                    if (!isNaN(w)) totalWorkers += w;
                    if (!isNaN(h)) totalHours += h;
                }
            });
        });

        return { totalWorkers, totalHours, activeProcs };
    }, [rows]);

    return (
        <div style={{
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            background: DESIGN_COLORS.background.main
        }}>
            {/* 상단 타이틀 + 통계 */}
            <header
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: SPACING.md,
                    padding: `${SPACING.lg}px ${SPACING.xl}px`,
                    background: DESIGN_COLORS.background.dark,
                    borderBottom: '2px solid transparent',
                    position: 'sticky',
                    top: 0,
                    zIndex: 10,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                }}
            >
                {/* 타이틀 행 */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                        <h1 style={{
                            margin: 0,
                            fontWeight: 800,
                            color: '#f4f6f8',
                            fontSize: 'clamp(26px, 2.3vw, 35px)',
                            letterSpacing: '-0.5px',
                        }}>
                            🚗 CP조립라인 실시간 생산 현황
                        </h1>
                        <span style={{
                            fontWeight: 600,
                            color: '#7F8C9A',
                            fontSize: 'clamp(12px, 1vw, 15px)',
                        }}>
              실시간 · 10초 자동갱신
            </span>
                    </div>

                    {/* 상태 표시 */}
                    <StatusIndicator
                        isPaused={isPaused}
                        isUpdating={isUpdating}
                        isLoading={loading}
                        lastUpdatedText={lastText}
                    />
                </div>

                {/* 통계 행 - 한 줄로 간결하게 */}
                <div style={{
                    display: 'flex',
                    gap: 14,
                    padding: '10px 0 0'
                }}>
                    <StatBadge
                        icon="⚙️"
                        label="활성 공정"
                        value={`${stats.activeProcs}개`}
                        color={STAT_COLORS.process}
                    />
                    <StatBadge
                        icon="👷"
                        label="총 작업인원"
                        value={`${stats.totalWorkers}명`}
                        color={STAT_COLORS.workers}
                    />
                    <StatBadge
                        icon="⏱"
                        label="총 투입공수"
                        value={`${stats.totalHours.toFixed(1)}h`}
                        color={STAT_COLORS.hours}
                    />
                </div>

                {/* 에러 표시 */}
                <ErrorAlert message={error} onDismiss={() => setError(null)} />
            </header>

            {/* 본문 */}
            <main style={{ flex: 1, overflow: 'auto', background: DESIGN_COLORS.background.dark }} role="main">
                {/* 헤더 */}
                <div style={{
                    ...gridColsStyle,
                    display: 'grid',
                    gap: GAP,
                    padding: `${PADDING_H}px ${SPACING.xl}px`,
                    position: 'sticky',
                    top: 0,
                    zIndex: 5,
                    background: DESIGN_COLORS.background.dark
                }} role="row">
                    {PROC_MAP.map((p, idx) => (
                        <div
                            key={p.key}
                            className="headCell"
                            role="columnheader"
                            aria-label={`${p.title} 공정`}
                            style={{
                                background: PROC_COLORS[idx % PROC_COLORS.length],
                                borderColor: PROC_ACCENT_COLORS[idx % PROC_ACCENT_COLORS.length],
                                color: PROC_ACCENT_COLORS[idx % PROC_ACCENT_COLORS.length],
                            }}
                        >
                            <span className="headIcon" aria-hidden="true">{p.icon}</span>
                            <span style={{ color: DESIGN_COLORS.text.primary }}>{p.title}</span>
                        </div>
                    ))}
                </div>

                {/* 바디 */}
                <div style={{
                    ...gridColsStyle,
                    display: 'grid',
                    gap: GAP,
                    padding: `0 ${SPACING.xl}px ${PADDING_H + 10}px`,
                    gridAutoRows: ROW_H,
                }} role="grid">
                    {rows.map((r, ri) => (
                        <React.Fragment key={`row_${ri}`}>
                            {PROC_MAP.map((p, ci) => {
                                const raw = r?.[p.key];
                                const parsed = parseCard(raw);
                                const has = !!parsed && parsed.lineCount >= 1;
                                const colBg = PROC_COLORS[ci % PROC_COLORS.length];
                                const accentColor = PROC_ACCENT_COLORS[ci % PROC_ACCENT_COLORS.length];

                                // 작업자 이름 추출 (utils의 extractWorkers 사용)
                                const workerNames = raw ? extractWorkers(raw) : [];

                                return (
                                    <div
                                        key={`${p.key}_${ri}`}
                                        className={`card ${has ? 'card--on' : 'card--blank'}`}
                                        style={has ? {
                                            background: colBg,
                                            borderColor: accentColor,
                                        } : undefined}
                                    >
                                        {has ? (
                                            <div className="cardBody">
                                                <div className="model" style={{ color: DESIGN_COLORS.text.primary }}>
                                                    {parsed.model} / {parsed.workNumber}
                                                </div>
                                                <div className="hr" style={{
                                                    background: `${accentColor}40`
                                                }} />
                                                <div className="stats">
                                                    <div className="statItem">
                            <span className="statIcon" style={{ color: accentColor }}>
                              👷
                            </span>
                                                        <span className="statValue">{parsed.workers}</span>
                                                        <span className="statUnit">명</span>
                                                    </div>
                                                    <div className="statItem">
                            <span className="statIcon" style={{ color: accentColor }}>
                              ⏱
                            </span>
                                                        <span className="statValue">{parsed.hours}</span>
                                                        <span className="statUnit">h</span>
                                                    </div>
                                                </div>
                                                {/* 작업자 이름 표시 */}
                                                {workerNames && workerNames.length > 0 && (
                                                    <div className="workers">
                                                        {workerNames.map((name, idx) => (
                                                            <span key={idx} className="workerName" style={{
                                                                background: `${accentColor}15`,
                                                                borderColor: `${accentColor}40`,
                                                            }}>
                                                                {name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        ) : null}
                                    </div>
                                );
                            })}
                        </React.Fragment>
                    ))}

                    {/* 로딩 스켈레톤 */}
                    {loading && rows.length === 0 && (
                        <>
                            {Array.from({ length: PROC_MAP.length * 2 }).map((_, i) => (
                                <div key={`skeleton_${i}`} className="card card--skeleton" />
                            ))}
                        </>
                    )}

                    {/* 빈 상태 */}
                    {!loading && rows.length === 0 && (
                        <div
                            style={{
                                gridColumn: '1 / -1',
                                textAlign: 'center',
                                padding: '60px 20px',
                                color: DESIGN_COLORS.text.muted,
                                fontSize: 17,
                                fontWeight: 600,
                            }}
                            role="status"
                            aria-label="데이터 없음"
                        >
                            📋 표시할 작업 데이터가 없습니다
                        </div>
                    )}
                </div>
            </main>

            <style jsx global>{`
                @keyframes pulse {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0.6; }
                }

                @keyframes shimmer {
                    0% { background-position: -1000px 0; }
                    100% { background-position: 1000px 0; }
                }

                @keyframes fadeInUp {
                    from {
                        opacity: 0;
                        transform: translateY(15px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }

                * { box-sizing: border-box; }

                .headCell {
                    height: 82px;
                    border: 2px solid;
                    border-radius: 8px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 4px;
                    font-weight: 800;
                    font-size: clamp(15px, 1.1vw, 22px);
                    box-shadow: 0 2px 8px rgba(0,0,0,0.08);
                    transition: all 0.2s ease;
                }
                .headCell:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.12);
                }
                .headIcon {
                    font-size: clamp(19px, 1.3vw, 26px);
                }

                .card {
                    border: 2px solid transparent;
                    border-radius: 8px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 14px;
                    transition: all 0.2s ease;
                    min-height: ${ROW_H - 2}px;
                    box-shadow: 0 1px 4px rgba(0,0,0,0.06);
                    animation: fadeInUp 0.3s ease;
                }
                .card--blank {
                    background: transparent;
                    border-color: transparent;
                    box-shadow: none;
                }
                .card--skeleton {
                    background: linear-gradient(90deg, #F0F2F5 25%, #E5E9ED 50%, #F0F2F5 75%);
                    background-size: 2000px 100%;
                    animation: shimmer 2s infinite;
                    border-color: transparent;
                }
                .card--on {
                    cursor: pointer;
                }
                .card--on:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 6px 16px rgba(0,0,0,0.12);
                }

                .cardBody {
                    width: 100%;
                    text-align: center;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 10px;
                }
                .model {
                    font-weight: 800;
                    letter-spacing: -0.3px;
                    line-height: 1.2;
                    font-size: clamp(18px, 1.25vw, 18px);
                    white-space: pre-line;
                }
                .hr {
                    width: 75%;
                    height: 2px;
                    border-radius: 1px;
                }
                .stats {
                    display: flex;
                    gap: 14px;
                    flex-wrap: wrap;
                    justify-content: center;
                }
                .statItem {
                    display: flex;
                    align-items: center;
                    gap: 5px;
                    font-weight: 700;
                    font-size: clamp(15px, 1.05vw, 19px);
                    color: #2C3E50;
                }
                .statIcon {
                    font-size: clamp(17px, 1.15vw, 21px);
                }
                .statValue {
                    font-weight: 800;
                }
                .statUnit {
                    font-weight: 600;
                    font-size: 0.85em;
                    color: #5F6C7B;
                }
                .workers {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 6px;
                    justify-content: center;
                    margin-top: 6px;
                }
                .workerName {
                    padding: 4px 10px;
                    border-radius: 12px;
                    border: 1.5px solid;
                    font-size: clamp(11px, 0.9vw, 12px);
                    font-weight: 600;
                    color: #2C3E50;
                    transition: all 0.2s ease;
                }
                .workerName:hover {
                    transform: scale(1.05);
                }
            `}</style>
        </div>
    );
}
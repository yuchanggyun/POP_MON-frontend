'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PROC_MAP, transformApiData, parseCard, extractWorkers } from './Procmappingutils';

/** ===== 설정 ===== */
// PROC_MAP은 utils에서 import

// 다크톤 색상 조합 - 깔끔하고 세련된 가시성
const COLORS = [
    '#2C3E50', '#34495E', '#2C4A5A', '#3D4E5F', '#3A3F54',
    '#2E5266', '#415A61', '#3C4F5C', '#445566',
    '#2B4858', // 다크 네이비
    '#2F5D62', // 다크 틸
    '#3E4A59', // 다크 슬레이트
    '#3B4D5C', // 다크 블루그레이
];

const ACCENT_COLORS = [
    '#64B5F6', '#81C784', '#FFB74D', '#BA68C8', '#4FC3F7',
    '#AED581', '#FFD54F', '#9575CD', '#F06292',
    '#4DD0E1', // 밝은 시안
    '#7CB342', // 밝은 그린
    '#E57373', // 밝은 레드
    '#FFA726', // 밝은 오렌지
];

const HEADER_H = 66;
const GAP = 8;
const ROW_H = 220;
const PADDING_H = 8;
const REFRESH_MS = 10_000;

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

            // API는 row 배열을 반환함 (각 row는 컬럼들의 객체)
            // 예: [{ col1: "드라이브유닛조립...", col2: "코어펌프조립..." }]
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

    // 작업자 이름으로 중복 제거하여 정확한 인원수 계산 + 작업자별 시간 계산
    const stats = useMemo(() => {
        const workerNames = new Set();
        const workerHours = new Map();
        let totalHours = 0;
        let activeProcs = 0;

        rows.forEach(r => {
            PROC_MAP.forEach(p => {
                const raw = r?.[p.key];
                if (!raw) return;

                const parsed = parseCard(raw);
                if (parsed) {
                    activeProcs++;

                    // extractWorkers 유틸리티 함수 사용
                    const currentWorkers = extractWorkers(raw);

                    currentWorkers.forEach(name => {
                        workerNames.add(name);
                    });

                    const h = parseFloat(parsed.hours);
                    if (!isNaN(h)) {
                        totalHours += h;

                        if (currentWorkers.length > 0) {
                            const hoursPerWorker = h / currentWorkers.length;
                            currentWorkers.forEach(worker => {
                                workerHours.set(worker, (workerHours.get(worker) || 0) + hoursPerWorker);
                            });
                        }
                    }
                }
            });
        });

        const standardWorkHours = 8.5;
        const standardManHours = workerNames.size * standardWorkHours;

        const workerHoursArray = Array.from(workerHours.entries())
            .map(([name, hours]) => ({ name, hours }))
            .sort((a, b) => b.hours - a.hours);

        return {
            totalWorkers: workerNames.size,
            totalHours,
            activeProcs,
            standardManHours,
            workerHoursArray
        };
    }, [rows]);

    return (
        <div style={{
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            background: '#F5F7FA'
        }}>
            {/* 상단 타이틀 + 통계 */}
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                    padding: '16px 20px',
                    background: '#1F4040',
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
                            color: '#f5f6f8',
                            fontSize: 'clamp(26px, 2.3vw, 45px)',
                            letterSpacing: '-0.5px',
                        }}>
                            🚗 CP 조립라인 금일 생산현황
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
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10
                    }}>
            <span style={{
                padding: '5px 14px',
                borderRadius: 6,
                background: isPaused
                    ? '#FFF4E6'
                    : (isUpdating ? '#E8F4F8' : '#E8F5E9'),
                border: `1.5px solid ${isPaused ? '#FFD54F' : (isUpdating ? '#5B8C9F' : '#66BB6A')}`,
                fontWeight: 700,
                fontSize: 20,
                color: isPaused ? '#E65100' : (isUpdating ? '#1B5E6F' : '#2E7D32'),
                letterSpacing: '0.5px',
            }}>
              {isPaused ? '⏸ 일시정지' : (isUpdating ? '↻ 갱신중' : '● 실시간')}
            </span>
                        <span style={{
                            fontSize: 13,
                            color: '#5F6C7B',
                            fontWeight: 600,
                            fontFamily: 'monospace'
                        }}>
              ⏱ {lastText}
            </span>
                    </div>
                </div>

                {/* 통계 행 */}
                <div style={{
                    display: 'flex',
                    gap: 14,
                    padding: '10px 0 0'
                }}>
                    <StatBadge
                        icon="⚙️"
                        label="활성 공정"
                        value={`${stats.activeProcs}개`}
                        color="#2C5282"
                    />
                    <StatBadge
                        icon="👷"
                        label="총 작업인원"
                        value={`${stats.totalWorkers}명`}
                        color="#C05621"
                    />
                    <StatBadge
                        icon="📊"
                        label="기준공수"
                        value={`${stats.standardManHours.toFixed(1)}h`}
                        color="#047857"
                    />
                    <StatBadge
                        icon="⏱"
                        label="총 투입공수"
                        value={`${stats.totalHours.toFixed(1)}h`}
                        color="#B83280"
                    />
                </div>

                {/* 에러 표시 */}
                {error && (
                    <div style={{
                        padding: '10px 14px',
                        background: '#FFEBEE',
                        border: '1.5px solid #EF5350',
                        borderRadius: 6,
                        color: '#C62828',
                        fontSize: 13,
                        fontWeight: 600,
                    }}>
                        ⚠️ {error}
                    </div>
                )}

                {/* 작업자별 작업시간 */}
                {stats.workerHoursArray.length > 0 && (
                    <div style={{
                        padding: '12px 16px',
                        background: '#1F4040',
                        border: '2px solid transparent',
                        borderRadius: 8,
                        boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                    }}>
                        <div style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color: '#f4f6f8',
                            marginBottom: 10,
                            letterSpacing: '0.3px'
                        }}>
                            👤 작업인원별 투입시간
                        </div>
                        <div style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 8,
                        }}>
                            {stats.workerHoursArray.map(({ name, hours }) => (
                                <div
                                    key={name}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        padding: '6px 12px',
                                        background: '#F8FAFB',
                                        border: '1.5px solid #D5DDE5',
                                        borderRadius: 6,
                                        fontSize: 13,
                                        fontWeight: 600,
                                    }}
                                >
                                    <span style={{ color: '#2C3E50' }}>{name}</span>
                                    <span style={{
                                        color: '#7F8C9A',
                                        fontSize: 12,
                                        fontWeight: 500,
                                    }}>
                                        |
                                    </span>
                                    <span style={{
                                        color: '#5B8C9F',
                                        fontWeight: 700,
                                        fontFamily: 'monospace'
                                    }}>
                                        {hours.toFixed(1)}h
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* 본문 */}
            <div style={{ flex: 1, overflow: 'auto', background: '#1F4040' }}>
                {/* 헤더 */}
                <div style={{
                    ...gridColsStyle,
                    display: 'grid',
                    gap: GAP,
                    padding: `${PADDING_H}px 20px`,
                    position: 'sticky',
                    top: 0,
                    zIndex: 5,
                    background: '#1F4040'
                }}>
                    {PROC_MAP.map((p, idx) => (
                        <div
                            key={p.key}
                            className="headCell"
                            style={{
                                background: COLORS[idx],
                                borderColor: ACCENT_COLORS[idx],
                                color: ACCENT_COLORS[idx],
                            }}
                        >
                            <span className="headIcon">{p.icon}</span>
                            <span style={{ color: '#FFFFFF', fontWeight: 800 }}>{p.title}</span>
                        </div>
                    ))}
                </div>

                {/* 바디 */}
                <div style={{
                    ...gridColsStyle,
                    display: 'grid',
                    gap: GAP,
                    padding: `0 20px ${PADDING_H + 10}px`,
                    gridAutoRows: `minmax(${ROW_H}px, auto)`,
                }}>
                    {rows.map((r, ri) => (
                        <React.Fragment key={`row_${ri}`}>
                            {PROC_MAP.map((p, ci) => {
                                const raw = r?.[p.key];
                                const parsed = parseCard(raw);
                                const has = !!parsed && parsed.lineCount >= 1;
                                const colBg = COLORS[ci];
                                const accentColor = ACCENT_COLORS[ci];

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
                                                <div className="model">
                                                    {parsed.model} / {parsed.workNumber}
                                                </div>
                                                <div className="hr" style={{
                                                    background: accentColor
                                                }} />
                                                <div className="stats">
                                                    <div className="statItem">
                            <span className="statIcon">
                              👷
                            </span>
                                                        <span className="statValue">{parsed.workers}</span>
                                                        <span className="statUnit">명</span>
                                                    </div>
                                                    <div className="statItem">
                            <span className="statIcon">
                              ⏱
                            </span>
                                                        <span className="statValue">{parsed.hours}</span>
                                                        <span className="statUnit">h</span>
                                                    </div>

                                                    {/* 작업자 이름 표시 */}
                                                    {workerNames && workerNames.length > 0 && (
                                                        <div className="workers">
                                                            {workerNames.map((name, idx) => (
                                                                <span key={idx} className="workerName" style={{
                                                                    borderColor: accentColor,
                                                                }}>
                                                                {name}
                                                            </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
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
                        <div style={{
                            gridColumn: '1 / -1',
                            textAlign: 'center',
                            padding: '60px 20px',
                            color: '#95A5B8',
                            fontSize: 17,
                            fontWeight: 600,
                        }}>
                            📋 표시할 작업 데이터가 없습니다
                        </div>
                    )}
                </div>
            </div>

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
                    height: 78px;
                    border: 1.5px solid;
                    border-radius: 10px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 6px;
                    font-weight: 800;
                    font-size: clamp(16px, 1.3vw, 24px);
                    box-shadow: 0 3px 12px rgba(0,0,0,0.15);
                    transition: all 0.2s ease;
                    letter-spacing: -0.3px;
                }
                .headCell:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 5px 18px rgba(0,0,0,0.25);
                }
                .headIcon {
                    font-size: clamp(22px, 1.5vw, 28px);
                    filter: drop-shadow(0 2px 4px rgba(0,0,0,0.1));
                }

                .card {
                    border: 1.5px solid;
                    border-radius: 10px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 14px;
                    transition: all 0.2s ease;
                    min-height: ${ROW_H - 2}px;
                    box-shadow: 0 3px 12px rgba(0,0,0,0.15);
                    animation: fadeInUp 0.3s ease;
                }
                .card--blank {
                    background: transparent;
                    border-color: transparent;
                    box-shadow: none;
                }
                .card--skeleton {
                    background: linear-gradient(90deg, #2C3E50 25%, #34495E 50%, #2C3E50 75%);
                    background-size: 2000px 100%;
                    animation: shimmer 2s infinite;
                    border-color: transparent;
                }
                .card--on {
                    cursor: pointer;
                }
                .card--on:hover {
                    transform: translateY(-3px);
                    box-shadow: 0 6px 20px rgba(0,0,0,0.25);
                    filter: brightness(1.1);
                }

                .cardBody {
                    width: 100%;
                    text-align: center;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 5px;
                }
                .model {
                    font-weight: 900;
                    letter-spacing: -0.5px;
                    line-height: 1.2;
                    font-size: clamp(18px, 1.1vw, 20px);
                    white-space: pre-line;
                    color: #FFFFFF;
                    text-shadow: 0 2px 4px rgba(0,0,0,0.2);
                }
                .hr {
                    width: 75%;
                    height: 2px;
                    border-radius: 1px;
                    opacity: 0.6;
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
                    font-size: clamp(15px, 1.1vw, 18px);
                    color: #FFFFFF;
                }
                .statIcon {
                    font-size: clamp(17px, 1.2vw, 20px);
                    filter: drop-shadow(0 1px 2px rgba(0,0,0,0.2));
                }
                .statValue {
                    font-weight: 800;
                    text-shadow: 0 1px 3px rgba(0,0,0,0.2);
                }
                .statUnit {
                    font-weight: 600;
                    font-size: 0.85em;
                    color: rgba(255, 255, 255, 0.8);
                }
                .workers {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 6px;
                    justify-content: center;
                    margin-top: 8px;
                }
                .workerName {
                    padding: 5px 12px;
                    border-radius: 14px;
                    border: 1.5px solid;
                    font-size: clamp(11px, 0.95vw, 13px);
                    font-weight: 700;
                    color: #FFFFFF;
                    transition: all 0.2s ease;
                    background: rgba(255, 255, 255, 0.1);
                    backdrop-filter: blur(4px);
                }
                .workerName:hover {
                    transform: scale(1.05);
                    background: rgba(255, 255, 255, 0.15);
                }
            `}</style>
        </div>
    );
}

// 통계 배지 컴포넌트
function StatBadge({ icon, label, value, color }) {
    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '12px 20px',
            background: '#FFFFFF',
            border: `2px solid ${color}30`,
            borderRadius: 8,
            flex: 1,
            minWidth: 220,
            boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
        }}>
            <span style={{
                fontSize: 32,
                lineHeight: 1,
            }}>
                {icon}
            </span>
            <div style={{
                fontSize: 28,
                fontWeight: 800,
                color: color,
                letterSpacing: '-0.5px',
                lineHeight: 1,
            }}>
                {label} {value}
            </div>
        </div>
    );
}
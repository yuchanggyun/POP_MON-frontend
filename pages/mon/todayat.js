'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';

/** ===== 설정 ===== */
const PROC_MAP = [
    { key: 'PROC_1', title: 'PROC_1', icon: '🔧' },
    { key: 'PROC_2', title: 'PROC_2', icon: '⚙️' },
    { key: 'PROC_3', title: 'PROC_3', icon: '🔩' },
    { key: 'PROC_4', title: 'PROC_4', icon: '🛠️' },
    { key: 'PROC_5', title: 'PROC_5', icon: '🏭' },
    { key: 'PROC_6', title: 'PROC_6', icon: '📦' },
    { key: 'PROC_7', title: 'PROC_7', icon: '🔬' },
    { key: 'PROC_8', title: 'PROC_8', icon: '✨' },
    { key: 'PROC_9', title: 'PROC_9', icon: '✓' },
    { key: 'PROC_10', title: 'PROC_10', icon: '🔄' },
    //{ key: 'PROC_11', title: 'PROC_11', icon: '🔌' },
    //{ key: 'PROC_12', title: 'PROC_12', icon: '📊' },
    //{ key: 'PROC_13', title: 'PROC_13', icon: '🎯' },
    //{ key: 'PROC_14', title: 'PROC_14', icon: '✅' },
];

// 자동차 제조업 컨셉 - 차분하고 전문적인 색상
const COLORS = [
    '#E8F4F8', // 연한 청록
    '#E3F2E8', // 연한 민트
    '#E8EEF4', // 연한 블루그레이
    '#F0EDE8', // 연한 베이지
    '#E8E8F0', // 연한 라벤더그레이
    '#E3F4F4', // 연한 시안
    '#F0F0E8', // 연한 아이보리
    '#E8F4ED', // 연한 그린그레이
    '#F0E8EC', // 연한 로즈그레이
    '#E8F0F4', // 연한 스카이블루
    '#F4E8F0', // 연한 핑크그레이
    '#E8F4E8', // 연한 라임그레이
    '#F0F4E8', // 연한 옐로우그레이
    '#F4E8E8', // 연한 코랄그레이
];

const ACCENT_COLORS = [
    '#5B8C9F', // 청록
    '#6B9B7F', // 민트그린
    '#5B7C9F', // 블루그레이
    '#9B8B6F', // 브라운그레이
    '#7B7B9F', // 퍼플그레이
    '#5B9B9B', // 틸
    '#9B9B6F', // 올리브
    '#6B9B8B', // 시그린
    '#9B6B7B', // 로즈그레이
    '#5B8CBF', // 스카이블루
    '#9B6B8F', // 핑크그레이
    '#6B9B6B', // 라임그린
    '#9B9B5B', // 옐로우그린
    '#9B6B6B', // 코랄
];

const HEADER_H = 72;
const GAP = 12;
const ROW_H = 220;
const PADDING_H = 16;
const REFRESH_MS = 10_000;

/** ===== 도우미 ===== */
function parseCard(text) {
    if (!text) return null;
    const raw = String(text).trim();
    if (raw.length < 5) return null;

    const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (lines.length === 0) return null;

    // 첫 번째 줄: 모델/호기
    const modelLine = lines[0];

    // 두 번째 줄: 공정명 (작업인원, 투입공수, 작업자로 시작하지 않는 줄)
    let procName = '';
    if (lines.length > 1) {
        const secondLine = lines[1];
        // "작업인원:", "투입공수:", "작업자:"로 시작하지 않으면 공정명으로 간주
        if (!secondLine.match(/^(작업인원|투입공수|작업자)\s*[:：]/)) {
            procName = secondLine;
        }
    }

    const mWorker = raw.match(/작업인원\s*[:：]?\s*(\d+)/);
    const mHours = raw.match(/투입공수\s*[:：]?\s*([0-9.]+)/);

    // 작업자 이름 추출
    const workersList = [];
    lines.forEach(line => {
        const workerMatch = line.match(/작업자\s*[:：]\s*(.+)/);
        if (workerMatch) {
            const workersPart = workerMatch[1];
            const names = workersPart.split(/[,，]/);
            names.forEach(name => {
                const cleanName = name.trim();
                if (cleanName.length >= 2 && cleanName.length <= 4 && /^[가-힣]+$/.test(cleanName)) {
                    workersList.push(cleanName);
                }
            });
        }
    });

    // 작업자별 시간 계산 (전체 투입공수 / 작업인원)
    const totalHours = mHours ? parseFloat(mHours[1]) : 0;
    const workerCount = workersList.length || (mWorker ? parseInt(mWorker[1]) : 1);
    const hoursPerWorker = workerCount > 0 ? totalHours / workerCount : 0;

    const workersWithHours = workersList.map(name => ({
        name,
        hours: hoursPerWorker
    }));

    return {
        model: modelLine,
        procName: procName,
        workers: mWorker ? mWorker[1] : '-',
        hours: mHours ? mHours[1] : '-',
        lineCount: lines.length,
        workersWithHours: workersWithHours
    };
}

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
            const r = await fetch('/api/TodatAT?factUnit=4', {
                cache: 'no-store',
                signal: controller.signal,
            });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const j = await r.json();
            const arr = Array.isArray(j) ? j : (Array.isArray(j?.data) ? j.data : []);
            setRows(arr);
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
        const workerNames = new Set(); // 중복 제거를 위한 Set
        const workerHours = new Map(); // 작업자별 투입공수 Map
        let totalHours = 0;
        let activeProcs = 0;

        rows.forEach(r => {
            PROC_MAP.forEach(p => {
                const raw = r?.[p.key];
                if (!raw) return;

                const parsed = parseCard(raw);
                if (parsed) {
                    activeProcs++;

                    // 작업자 이름 추출 (예: "작업자: 길대현,김수현,박문흠,성의현,이주현,장은수")
                    const rawText = String(raw);
                    const lines = rawText.split(/\r?\n/);
                    const currentWorkers = [];

                    // "작업자:" 라벨이 있는 라인에서 이름 추출
                    lines.forEach(line => {
                        const workerMatch = line.match(/작업자\s*[:：]\s*(.+)/);
                        if (workerMatch) {
                            const workersPart = workerMatch[1];
                            // 쉼표로 분리 (한글/영문 쉼표 모두 지원)
                            const names = workersPart.split(/[,，]/);
                            names.forEach(name => {
                                const cleanName = name.trim();
                                // 한글 이름만 (2-4자)
                                if (cleanName.length >= 2 && cleanName.length <= 4 && /^[가-힣]+$/.test(cleanName)) {
                                    workerNames.add(cleanName);
                                    currentWorkers.push(cleanName);
                                }
                            });
                        }
                    });

                    // 투입공수는 합산
                    const h = parseFloat(parsed.hours);
                    if (!isNaN(h)) {
                        totalHours += h;

                        // 각 작업자에게 투입공수를 분배 (작업 인원수로 나눔)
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

        // 기준공수 계산: 작업인원 × 근무시간
        // 08:30~12:00 (3.5h) + 13:00~18:00 (5h) = 8.5h
        const standardWorkHours = 8.5;
        const standardManHours = workerNames.size * standardWorkHours;

        // 작업자별 시간을 배열로 변환하고 시간 순으로 정렬
        const workerHoursArray = Array.from(workerHours.entries())
            .map(([name, hours]) => ({ name, hours }))
            .sort((a, b) => b.hours - a.hours);

        return {
            totalWorkers: workerNames.size, // Set의 크기 = 중복 제거된 실제 인원수
            totalHours,
            activeProcs,
            standardManHours, // 기준공수 추가
            workerHoursArray // 작업자별 시간 배열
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
                    background: '#FFFFFF',
                    borderBottom: '2px solid #E0E5EB',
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
                            color: '#2C3E50',
                            fontSize: 'clamp(26px, 2.3vw, 38px)',
                            letterSpacing: '-0.5px',
                        }}>
                            🚗 AT 브레이커 조립라인 금일 생산현황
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
                        background: '#FFFFFF',
                        border: '2px solid #E0E5EB',
                        borderRadius: 8,
                        boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                    }}>
                        <div style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color: '#5F6C7B',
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
            <div style={{ flex: 1, overflow: 'auto', background: '#F5F7FA' }}>
                {/* 헤더 */}
                <div style={{
                    ...gridColsStyle,
                    display: 'grid',
                    gap: GAP,
                    padding: `${PADDING_H}px 20px`,
                    position: 'sticky',
                    top: 0,
                    zIndex: 5,
                    background: '#F5F7FA'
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
                            <span style={{ color: '#2C3E50' }}>{p.key}</span>
                        </div>
                    ))}
                </div>

                {/* 바디 */}
                <div style={{
                    ...gridColsStyle,
                    display: 'grid',
                    gap: GAP,
                    padding: `0 20px ${PADDING_H + 10}px`,
                    gridAutoRows: ROW_H,
                }}>
                    {rows.map((r, ri) => (
                        <React.Fragment key={`row_${ri}`}>
                            {PROC_MAP.map((p, ci) => {
                                const raw = r?.[p.key];
                                const parsed = parseCard(raw);
                                const has = !!parsed && parsed.lineCount >= 1;
                                const colBg = COLORS[ci];
                                const accentColor = ACCENT_COLORS[ci];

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
                                                <div className="model" style={{ color: '#2C3E50' }}>
                                                    {parsed.model}
                                                </div>
                                                {parsed.procName && (
                                                    <div className="procName" style={{
                                                        color: accentColor,
                                                        fontSize: 'clamp(14px, 1vw, 15px)',
                                                        fontWeight: 700,
                                                        marginTop: '-4px'
                                                    }}>
                                                        {parsed.procName}
                                                    </div>
                                                )}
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
                                                {parsed.workersWithHours && parsed.workersWithHours.length > 0 && (
                                                    <div style={{
                                                        marginTop: '8px',
                                                        paddingTop: '8px',
                                                        borderTop: `1px solid ${accentColor}30`,
                                                        width: '100%',
                                                        display: 'flex',
                                                        flexWrap: 'wrap',
                                                        justifyContent: 'center',
                                                        gap: '6px'
                                                    }}>
                                                        {parsed.workersWithHours.map((worker, idx) => (
                                                            <div key={idx} style={{
                                                                fontSize: 'clamp(12px, 0.9vw, 15px)',
                                                                color: '#2C3E50',
                                                                fontWeight: 600,
                                                                padding: '2px 8px',
                                                                background: `${accentColor}15`,
                                                                borderRadius: '4px'
                                                            }}>
                                                                {worker.name}
                                                            </div>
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
                    border: 2px solid #D5DDE5;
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
                    font-size: clamp(15px, 1.25vw, 15px);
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
            `}</style>
        </div>
    );
}

// 통계 배지 컴포넌트 - 한 줄로 간결하게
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
                fontSize: 35,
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
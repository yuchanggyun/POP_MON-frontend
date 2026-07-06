'use client';
// FE사업부 제관 부문 금일 작업 실적 모니터링
// - 존 배치는 제관 라인 보드(쇼트/하도 ~ 파이프 절단) 도면 기준
// - 데이터: /api/today-jegwan (EVDM_TPDPOPDailyWork × DailyWorker 직조회, READ-ONLY)
// - 금일 실적 0건이면 최근 실적일 자동 폴백 표시 (월요일 → 지난 금요일 등)
import React, { useEffect, useMemo, useRef, useState } from 'react';

const REFRESH_MS = 60_000;

/** 존 레이아웃: 14컬럼 × 3행 (제관 라인 도면 배치) */
const ZONES = [
    { name: '쇼트/하도', area: '1 / 1 / 2 / 3' },
    { name: '제관 지그 작업', area: '1 / 3 / 2 / 9', labelOnly: true },
    { name: '단품취부', area: '1 / 9 / 2 / 12' },
    { name: '서브작업', area: '1 / 12 / 2 / 15' },
    { name: '출하대기장소', area: '2 / 1 / 3 / 5', labelOnly: true },
    { name: '화염교정', area: '2 / 5 / 3 / 9' },
    { name: '가조립 레일용접', area: '2 / 9 / 3 / 15' },
    { name: '본용접', area: '3 / 1 / 4 / 5' },
    { name: '사상 및 수정작업', area: '3 / 5 / 4 / 9' },
    { name: '단품용접', area: '3 / 9 / 4 / 12' },
    { name: '파이프 절단', area: '3 / 12 / 4 / 15' },
];
const KNOWN_ZONES = new Set(ZONES.map((z) => z.name));

/** 작업상태 → 색상 (보드 범례와 동일한 시각 언어) */
const STATUS_STYLES = {
    2000278001: { label: '작업중', bg: '#F5B301', fg: '#1A1A0A' },   // 노랑
    2000278004: { label: '작업완료', bg: '#67C23A', fg: '#0E2306' }, // 초록
    2000278002: { label: '작업중단', bg: '#4FB3E8', fg: '#04202F' }, // 파랑
    2000278003: { label: '퇴근', bg: '#4FB3E8', fg: '#04202F' },     // 파랑
    2000278005: { label: '작업대기', bg: '#9AA5B5', fg: '#151A21' }, // 회색
};
const STATUS_FALLBACK = { label: '-', bg: '#9AA5B5', fg: '#151A21' };

const LEGEND = [
    { label: '작업중', color: '#F5B301' },
    { label: '작업완료', color: '#67C23A' },
    { label: '중단/퇴근', color: '#4FB3E8' },
    { label: '대기/기타', color: '#9AA5B5' },
];

const fmtDate = (ymd) =>
    ymd && ymd.length === 8 ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : '';

export default function TodayJegwanMonitor() {
    const [payload, setPayload] = useState(null); // /api/today-jegwan data
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isUpdating, setIsUpdating] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [pickedDate, setPickedDate] = useState(''); // '' = 금일(자동 폴백)

    const timerRef = useRef(null);
    const runningRef = useRef(false);
    const abortRef = useRef(null);
    const pickedRef = useRef('');
    pickedRef.current = pickedDate;

    const clearTimer = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    };

    const scheduleNext = () => {
        clearTimer();
        timerRef.current = setTimeout(async () => {
            if (!document.hidden && navigator.onLine) {
                await load(pickedRef.current);
            }
            scheduleNext();
        }, REFRESH_MS);
    };

    async function load(dateStr) {
        if (runningRef.current) return;
        runningRef.current = true;
        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setIsUpdating(true);
        try {
            const qs = dateStr ? `?date=${dateStr}` : '';
            const r = await fetch(`/api/today-jegwan${qs}`, {
                cache: 'no-store',
                signal: controller.signal,
            });
            const j = await r.json();
            if (!r.ok || !j.ok) throw new Error(j?.error || `HTTP ${r.status}`);
            setPayload(j.data);
            setLastUpdated(new Date());
            setError(null);
        } catch (e) {
            if (e.name !== 'AbortError') {
                setError('데이터 로딩 실패: ' + (e.message || ''));
            }
        } finally {
            setLoading(false);
            setIsUpdating(false);
            runningRef.current = false;
        }
    }

    useEffect(() => {
        (async () => {
            await load('');
            scheduleNext();
        })();
        const onVis = async () => {
            if (!document.hidden && navigator.onLine) {
                await load(pickedRef.current);
                scheduleNext();
            } else {
                clearTimer();
            }
        };
        document.addEventListener('visibilitychange', onVis);
        window.addEventListener('online', onVis);
        window.addEventListener('offline', onVis);
        return () => {
            document.removeEventListener('visibilitychange', onVis);
            window.removeEventListener('online', onVis);
            window.removeEventListener('offline', onVis);
            clearTimer();
            if (abortRef.current) abortRef.current.abort();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onDateChange = async (e) => {
        const v = e.target.value; // YYYY-MM-DD | ''
        setPickedDate(v);
        setLoading(true);
        await load(v);
        scheduleNext();
    };

    const cards = payload?.cards ?? [];
    const summary = payload?.summary ?? { activeZones: 0, units: 0, workers: 0, totalHours: 0 };

    const cardsByZone = useMemo(() => {
        const map = new Map();
        for (const c of cards) {
            const list = map.get(c.zone) || [];
            map.set(c.zone, [...list, c]);
        }
        return map;
    }, [cards]);

    // 도면에 없는 존(자주검사/기타 제관 등)에 실적이 있으면 하단에 자동 추가
    const extraZones = useMemo(
        () => Array.from(cardsByZone.keys()).filter((z) => !KNOWN_ZONES.has(z)),
        [cardsByZone],
    );

    const displayDate = fmtDate(payload?.date ?? '');
    const lastText = lastUpdated
        ? new Intl.DateTimeFormat('ko-KR', {
            hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
        }).format(lastUpdated)
        : '-';

    return (
        <div className="board">
            {/* 상단 바 */}
            <header className="topbar">
                <div className="legend">
                    {LEGEND.map((l) => (
                        <span key={l.label} className="legendChip" style={{ background: l.color }}>
                            {l.label}
                        </span>
                    ))}
                </div>
                <h1 className="title">금일 작업 실적 - FE사업부 제관 부문</h1>
                <div className="controls">
                    <input
                        type="date"
                        className="datePick"
                        value={pickedDate}
                        onChange={onDateChange}
                        aria-label="조회 일자"
                    />
                    <span className={`live ${isUpdating ? 'live--busy' : ''}`}>
                        {isUpdating ? '↻ 갱신중' : '● 실시간'}
                    </span>
                    <span className="clock">⏱ {lastText}</span>
                </div>
            </header>

            {/* 요약 통계 */}
            <div className="stats">
                <div className="stat"><span className="statLabel">조회 일자</span><span className="statValue">{displayDate || '-'}</span></div>
                <div className="stat"><span className="statLabel">활성 공정</span><span className="statValue">{summary.activeZones}개</span></div>
                <div className="stat"><span className="statLabel">작업 호기</span><span className="statValue">{summary.units}대</span></div>
                <div className="stat"><span className="statLabel">작업 인원</span><span className="statValue">{summary.workers}명</span></div>
                <div className="stat"><span className="statLabel">총 투입공수</span><span className="statValue">{summary.totalHours.toFixed(1)}h</span></div>
                {payload?.autoFallback && (
                    <div className="fallback">
                        금일 실적 없음 → 최근 실적일 <b>{displayDate}</b> 표시중
                    </div>
                )}
                {error && <div className="error">⚠️ {error}</div>}
            </div>

            {/* 존 그리드 */}
            <main className="grid">
                {ZONES.map((z) => (
                    <Zone
                        key={z.name}
                        zone={z}
                        cards={cardsByZone.get(z.name) || []}
                        loading={loading}
                    />
                ))}
                {extraZones.map((name, i) => (
                    <Zone
                        key={name}
                        zone={{ name, area: `4 / ${1 + i * 4} / 5 / ${5 + i * 4}` }}
                        cards={cardsByZone.get(name) || []}
                        loading={loading}
                    />
                ))}
                {!loading && cards.length === 0 && !error && (
                    <div className="empty">표시할 제관 작업 실적이 없습니다</div>
                )}
            </main>

            <style jsx>{`
                .board {
                    min-height: 100vh;
                    display: flex;
                    flex-direction: column;
                    background: #0e1626;
                    color: #eef2f8;
                }
                .topbar {
                    display: flex;
                    align-items: center;
                    gap: 16px;
                    padding: 12px 20px;
                    background: #101b2d;
                    border-bottom: 2px solid #263654;
                }
                .legend {
                    display: flex;
                    gap: 6px;
                    flex: 0 0 auto;
                }
                .legendChip {
                    padding: 4px 10px;
                    border-radius: 6px;
                    font-size: 13px;
                    font-weight: 800;
                    color: #10141c;
                }
                .title {
                    flex: 1;
                    margin: 0;
                    text-align: center;
                    font-size: clamp(22px, 2.4vw, 38px);
                    font-weight: 900;
                    letter-spacing: -0.5px;
                    color: #ffffff;
                }
                .controls {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    flex: 0 0 auto;
                }
                .datePick {
                    background: #16213a;
                    color: #eef2f8;
                    border: 1.5px solid #33456b;
                    border-radius: 6px;
                    padding: 5px 8px;
                    font-size: 14px;
                    font-weight: 700;
                    color-scheme: dark;
                }
                .live {
                    padding: 5px 12px;
                    border-radius: 6px;
                    background: #143024;
                    border: 1.5px solid #2e7d4f;
                    color: #7de3a8;
                    font-size: 14px;
                    font-weight: 800;
                    white-space: nowrap;
                }
                .live--busy {
                    background: #14263a;
                    border-color: #3b6e9b;
                    color: #7cc4f0;
                }
                .clock {
                    font-family: monospace;
                    font-size: 14px;
                    font-weight: 700;
                    color: #9fb0c8;
                }
                .stats {
                    display: flex;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 10px;
                    padding: 10px 20px;
                    background: #101b2d;
                    border-bottom: 2px solid #263654;
                }
                .stat {
                    display: flex;
                    align-items: baseline;
                    gap: 8px;
                    padding: 8px 16px;
                    background: #16213a;
                    border: 1.5px solid #33456b;
                    border-radius: 8px;
                }
                .statLabel {
                    font-size: 14px;
                    font-weight: 700;
                    color: #9fb0c8;
                }
                .statValue {
                    font-size: 22px;
                    font-weight: 900;
                    color: #ffffff;
                    font-variant-numeric: tabular-nums;
                }
                .fallback {
                    padding: 8px 14px;
                    background: #3a2f14;
                    border: 1.5px solid #8a6d1f;
                    border-radius: 8px;
                    color: #f2d27c;
                    font-size: 14px;
                    font-weight: 700;
                }
                .error {
                    padding: 8px 14px;
                    background: #3a1620;
                    border: 1.5px solid #a04455;
                    border-radius: 8px;
                    color: #f2a0ae;
                    font-size: 14px;
                    font-weight: 700;
                }
                .grid {
                    flex: 1;
                    display: grid;
                    grid-template-columns: repeat(14, minmax(0, 1fr));
                    grid-auto-rows: minmax(210px, auto);
                    gap: 12px;
                    padding: 16px 20px 24px;
                }
                .empty {
                    grid-column: 1 / -1;
                    text-align: center;
                    padding: 50px 20px;
                    color: #6c7c96;
                    font-size: 18px;
                    font-weight: 700;
                }
            `}</style>
        </div>
    );
}

function Zone({ zone, cards, loading }) {
    const hasCards = cards.length > 0;
    return (
        <section className={`zone ${zone.labelOnly && !hasCards ? 'zone--label' : ''}`} style={{ gridArea: zone.area }}>
            {zone.labelOnly && !hasCards ? (
                <div className="zoneAreaLabel">{zone.name}</div>
            ) : (
                <>
                    <div className="zoneHead">{zone.name}</div>
                    <div className="zoneBody">
                        {cards.map((c) => (
                            <JegwanCard key={c.workSeq} card={c} />
                        ))}
                        {loading && !hasCards && <div className="skeleton" />}
                    </div>
                </>
            )}
            <style jsx>{`
                .zone {
                    display: flex;
                    flex-direction: column;
                    background: #16213a;
                    border: 1.5px solid #c7d3e8;
                    border-radius: 6px;
                    padding: 10px;
                    min-height: 190px;
                }
                .zone--label {
                    justify-content: center;
                    align-items: center;
                }
                .zoneAreaLabel {
                    font-size: clamp(22px, 2vw, 34px);
                    font-weight: 800;
                    color: #d7e1f2;
                    letter-spacing: 2px;
                }
                .zoneHead {
                    align-self: center;
                    min-width: 55%;
                    text-align: center;
                    padding: 8px 18px;
                    margin-bottom: 10px;
                    background: #3a4356;
                    border: 1px solid #56617a;
                    border-radius: 8px;
                    font-size: clamp(15px, 1.2vw, 20px);
                    font-weight: 800;
                    color: #ffffff;
                    white-space: nowrap;
                }
                .zoneBody {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                    overflow-y: auto;
                }
                .skeleton {
                    height: 64px;
                    border-radius: 6px;
                    background: linear-gradient(90deg, #1b2740 25%, #22304e 50%, #1b2740 75%);
                    background-size: 400px 100%;
                    animation: shimmer 1.6s infinite;
                }
                @keyframes shimmer {
                    0% { background-position: -400px 0; }
                    100% { background-position: 400px 0; }
                }
            `}</style>
        </section>
    );
}

function JegwanCard({ card }) {
    const st = STATUS_STYLES[card.workStatus] ?? STATUS_FALLBACK;
    const workerText = card.workers.map((w) => w.name).filter(Boolean).join(', ');
    return (
        <div className="card" style={{ borderLeftColor: st.bg }}>
            <div className="row1">
                <span className="unit">
                    {card.modelName || '-'}/{card.serialNo || '-'}
                </span>
                {card.dan && <span className="dan">{card.dan}</span>}
                <span className="status" style={{ background: st.bg, color: st.fg }}>
                    {st.label}
                </span>
            </div>
            <div className="row2">
                <span>👷 {card.workerCount}명</span>
                <span>⏱ {card.totalHours.toFixed(1)}h</span>
                {workerText && <span className="names">{workerText}</span>}
            </div>
            <style jsx>{`
                .card {
                    background: #1d2a47;
                    border: 1px solid #33456b;
                    border-left: 5px solid;
                    border-radius: 6px;
                    padding: 8px 10px;
                }
                .row1 {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    flex-wrap: wrap;
                }
                .unit {
                    font-size: clamp(14px, 1.05vw, 18px);
                    font-weight: 900;
                    color: #ffffff;
                    letter-spacing: -0.3px;
                }
                .dan {
                    padding: 1px 8px;
                    border-radius: 10px;
                    background: #33456b;
                    color: #cfdcf2;
                    font-size: 12px;
                    font-weight: 800;
                }
                .status {
                    margin-left: auto;
                    padding: 2px 9px;
                    border-radius: 5px;
                    font-size: 12px;
                    font-weight: 900;
                    white-space: nowrap;
                }
                .row2 {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    margin-top: 5px;
                    font-size: 13px;
                    font-weight: 700;
                    color: #b9c7dd;
                    flex-wrap: wrap;
                }
                .names {
                    color: #8fa2c0;
                    font-weight: 600;
                }
            `}</style>
        </div>
    );
}

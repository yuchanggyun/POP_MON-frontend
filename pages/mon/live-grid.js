'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    COLORS as DESIGN_COLORS,
    PROC_COLORS,
    SPACING,
    LAYOUT
} from '../../styles/design-tokens';

/** ===== 설정 ===== */
const PROC_MAP = [
    { key: 'PROC_1',  title: '드라이브유닛조립' },
    { key: 'PROC_2',  title: '코어펌프조립' },
    { key: 'PROC_3',  title: '레그조립' },
    { key: 'PROC_4',  title: '샤시개조' },
    { key: 'PROC_5',  title: '메인조립' },
    { key: 'PROC_6',  title: '샤시탑재' },
    { key: 'PROC_7',  title: '시험' },
    { key: 'PROC_8',  title: '액세서리' },
    { key: 'PROC_9',  title: '확인검사' },
];

const HEADER_H = 64;
const GAP = SPACING.md;
const ROW_H = 170;
const PADDING_H = SPACING.md;
const REFRESH_MS = LAYOUT.refreshMs;

/** ===== 도우미 ===== */
function parseCard(text) {
    if (!text) return null;
    const raw = String(text).trim();
    if (raw.length < 5) return null;

    const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (lines.length === 0) return null;

    const modelLine = lines[0];
    const mWorker = raw.match(/작업인원\s*[:：]?\s*(\d+)/);
    const mHours  = raw.match(/투입공수\s*[:：]?\s*([0-9.]+)/);

    return {
        model: modelLine,
        workers: mWorker ? mWorker[1] : '-',
        hours:   mHours  ? mHours[1]  : '-',
        lineCount: lines.length
    };
}

export default function TodayMonitor() {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [isPaused, setIsPaused] = useState(false); // 탭 비활성/오프라인 등

    // 타이머/상태 ref
    const timerRef = useRef(null);
    const runningRef = useRef(false);
    const abortRef = useRef(null);

    // 안전한 스케줄링: load가 끝난 다음 다음 tick 예약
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

    // Fetch
    async function load() {
        if (runningRef.current) return; // 동시 요청 방지
        runningRef.current = true;

        // 이전 요청 취소
        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setLoading(true);
        try {
            const r = await fetch('/api/live-grid?factUnit=2', {
                cache: 'no-store',
                signal: controller.signal,
            });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const j = await r.json();
            const arr = Array.isArray(j) ? j : (Array.isArray(j?.data) ? j.data : []);
            setRows(arr);
            setLastUpdated(new Date());
        } catch (e) {
            // 네트워크/취소 에러는 조용히 로깅
            // console.warn('load failed', e);
        } finally {
            setLoading(false);
            runningRef.current = false;
        }
    }

    // 초기 구동 + 타이머
    useEffect(() => {
        (async () => {
            await load();
            scheduleNext();
        })();

        // 탭 가시성 변화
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

        // 온라인/오프라인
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

    // grid columns: 9개 고정
    const gridColsStyle = useMemo(
        () => ({ gridTemplateColumns: `repeat(${PROC_MAP.length}, 1fr)` }),
        []
    );

    const lastText = lastUpdated
        ? new Intl.DateTimeFormat('ko-KR', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(lastUpdated)
        : '-';

    return (
        <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: '#f7fafe' }}>
            {/* 상단 타이틀 */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 12,
                    height: HEADER_H,
                    padding: '8px 16px',
                    background: '#f7fafe',
                    position: 'sticky',
                    top: 0,
                    zIndex: 10,
                }}
            >
                <h1
                    style={{
                        margin: 0,
                        fontWeight: 900,
                        lineHeight: 1.1,
                        fontSize: 'clamp(32px, 2.2vw, 42px)',
                        textAlign: 'center',
                    }}
                >
                    금일 실시간 작업 현황
                    <span
                        style={{
                            marginLeft: 10,
                            fontWeight: 600,
                            color: '#6b7280',
                            fontSize: 'clamp(14px, 1.2vw, 18px)',
                        }}
                    >
            (자동 10초 갱신)
          </span>
                </h1>

                {/* 상태 표시 */}
                <div style={{ position: 'absolute', right: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
              style={{
                  padding: '2px 10px',
                  borderRadius: 999,
                  border: '1px solid',
                  borderColor: isPaused ? '#f59e0b55' : '#10b98155',
                  background: isPaused ? '#f59e0b15' : '#10b98115',
                  color: isPaused ? '#b45309' : '#065f46',
                  fontWeight: 800,
                  fontSize: 12,
              }}
          >
            {isPaused ? 'PAUSED' : (loading ? 'LOADING' : 'LIVE')}
          </span>
                    <span style={{ fontSize: 12, color: '#6b7280' }}>⏱ {lastText}</span>
                </div>
            </div>

            {/* 본문 */}
            <div style={{ flex: 1, overflow: 'auto' }}>
                {/* 헤더: 9칸 고정 */}
                <div
                    style={{
                        ...gridColsStyle,
                        display: 'grid',
                        gap: GAP,
                        padding: `0 14px ${PADDING_H}px`,
                        position: 'sticky',
                        top: 0,
                        zIndex: 5,
                        background: '#f7fafe'
                    }}
                >
                    {PROC_MAP.map((p, idx) => (
                        <div
                            key={p.key}
                            className="headCell"
                            style={{
                                background: PROC_COLORS[idx % PROC_COLORS.length],
                                borderColor: PROC_COLORS[idx % PROC_COLORS.length],
                            }}
                        >
                            {p.title}
                        </div>
                    ))}
                </div>

                {/* 바디 */}
                <div
                    style={{
                        ...gridColsStyle,
                        display: 'grid',
                        gap: GAP,
                        padding: `0 14px ${PADDING_H + 6}px`,
                        gridAutoRows: ROW_H,
                    }}
                >
                    {rows.map((r, ri) => (
                        <React.Fragment key={`row_${ri}`}>
                            {PROC_MAP.map((p, ci) => {
                                const raw = r?.[p.key];
                                const parsed = parseCard(raw);
                                const has = !!parsed && parsed.lineCount >= 1;
                                const colBg = PROC_COLORS[ci % PROC_COLORS.length];

                                return (
                                    <div
                                        key={`${p.key}_${ri}`}
                                        className={`card ${has ? 'card--on' : 'card--blank'}`}
                                        style={has ? { background: colBg, borderColor: colBg } : undefined}
                                        aria-hidden={has ? undefined : 'true'}
                                    >
                                        {has ? (
                                            <div className="cardBody">
                                                <div className="model">{parsed.model}</div>
                                                <div className="hr" />
                                                <div className="stats">
                                                    <div><span className="label">작업인원</span>: {parsed.workers}</div>
                                                    <div><span className="label">투입공수</span>: {parsed.hours}</div>
                                                </div>
                                            </div>
                                        ) : null}
                                    </div>
                                );
                            })}
                        </React.Fragment>
                    ))}

                    {rows.length === 0 && !loading && (
                        <>
                            {Array.from({ length: PROC_MAP.length }).map((_, i) => (
                                <div key={`empty_${i}`} className="card card--blank" aria-hidden="true" />
                            ))}
                        </>
                    )}
                </div>
            </div>

            <style jsx global>{`
        * { box-sizing: border-box; }

        .headCell {
          height: 76px;
          border: 1px solid;
          border-radius: 14px;
          display: flex; align-items: center; justify-content: center;
          font-weight: 900;
          font-size: clamp(18px, 1.2vw, 30px);
          color: #1f2a44;
        }

        .card {
          border: 1px solid #e7edf5;
          border-radius: 18px;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 10px 12px;
          transition: transform .06s ease;
          min-height: ${ROW_H - 2}px;
        }
        .card--blank {
          background: #f7fafe;
          border-color: transparent;
          box-shadow: none;
          pointer-events: none;
        }
        .card--on:hover { transform: translateY(-1px); }

        .cardBody {
          width: 100%;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }
        .model {
          font-weight: 800;
          letter-spacing: 0.3px;
          line-height: 1.15;
          font-size: clamp(22px, 1.2vw, 25px);
          color: #1a1a1a;
          white-space: pre-line;
        }
        .hr {
          width: 72%;
          height: 1px;
          background: rgba(0,0,0,.08);
        }
        .stats {
          font-weight: 800;
          line-height: 1.2;
          font-size: clamp(18px, 1.05vw, 22px);
          color: #0f172a;
        }
        .stats .label { font-weight: 900; }
      `}</style>
        </div>
    );
}

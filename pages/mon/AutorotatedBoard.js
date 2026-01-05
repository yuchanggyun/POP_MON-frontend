'use client';
import React, { useEffect, useState } from 'react';
import TodayMonitor from './TodayMonitor';
import LiveMonitor from './LiveMonitor';
import FeMonitor from './todayfe';

const SWITCH_INTERVAL = 10_000; // 10초

export default function AutoRotateDashboard() {
    const [currentView, setCurrentView] = useState(0); // 0: TodayMonitor, 1: LiveMonitor

    useEffect(() => {
        // 10초마다 페이지 전환
        const interval = setInterval(() => {
            setCurrentView(prev => (prev === 0 ? 1 : 0));
        }, SWITCH_INTERVAL);

        return () => clearInterval(interval);
    }, []);

    return (
        <div style={{
            width: '100%',
            height: '100vh',
            overflow: 'hidden'
        }}>
            {/* 페이드 인/아웃 효과와 함께 컴포넌트 전환 */}
            <div style={{
                opacity: currentView === 0 ? 1 : 0,
                transition: 'opacity 0.5s ease-in-out',
                position: currentView === 0 ? 'relative' : 'absolute',
                width: '100%',
                height: '100%',
                pointerEvents: currentView === 0 ? 'auto' : 'none',
            }}>
                {currentView === 0 && <TodayMonitor />}
            </div>

            <div style={{
                opacity: currentView === 1 ? 1 : 0,
                transition: 'opacity 0.5s ease-in-out',
                position: currentView === 1 ? 'relative' : 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                pointerEvents: currentView === 1 ? 'auto' : 'none',
            }}>
                {currentView === 1 && <LiveMonitor />}
            </div>

            {/* 하단 인디케이터 (선택사항) */}
            <div style={{
                position: 'fixed',
                bottom: 20,
                right: 20,
                display: 'flex',
                gap: 8,
                zIndex: 1000,
                background: 'rgba(255, 255, 255, 0.9)',
                padding: '8px 12px',
                borderRadius: 20,
                boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            }}>
                <div style={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: currentView === 0 ? '#5B8C9F' : '#D5DDE5',
                    transition: 'all 0.3s ease',
                }} />
                <div style={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: currentView === 1 ? '#5B8C9F' : '#D5DDE5',
                    transition: 'all 0.3s ease',
                }} />
            </div>

            {/* 진행 바 (선택사항) */}
            <div style={{
                position: 'fixed',
                top: 0,
                left: 0,
                width: '100%',
                height: 3,
                background: '#E0E5EB',
                zIndex: 1001,
            }}>
                <div
                    style={{
                        height: '100%',
                        background: 'linear-gradient(90deg, #5B8C9F, #6B9B7F)',
                        width: '0%',
                        animation: `progress ${SWITCH_INTERVAL}ms linear infinite`,
                    }}
                />
            </div>

            <style jsx global>{`
                @keyframes progress {
                    from {
                        width: 0%;
                    }
                    to {
                        width: 100%;
                    }
                }
            `}</style>
        </div>
    );
}
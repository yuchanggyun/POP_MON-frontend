import { useEffect, useRef, useState, useCallback } from 'react';
import { LAYOUT } from '../styles/design-tokens';

/**
 * useAutoRefresh - 자동 갱신 로직을 위한 커스텀 훅
 * @param {Function} fetchFn - 데이터를 가져오는 비동기 함수 (AbortSignal을 인자로 받음)
 * @param {Object} options - 옵션
 * @param {number} options.refreshMs - 갱신 주기 (기본값: 10000ms)
 * @param {boolean} options.immediate - 마운트 시 즉시 실행 여부 (기본값: true)
 */
export default function useAutoRefresh(fetchFn, options = {}) {
  const {
    refreshMs = LAYOUT.refreshMs,
    immediate = true,
  } = options;

  const [loading, setLoading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [data, setData] = useState(null);

  const timerRef = useRef(null);
  const runningRef = useRef(false);
  const abortRef = useRef(null);
  const hasDataRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const load = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;

    // 이전 요청 취소
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    // 데이터가 있으면 isUpdating, 없으면 loading
    if (hasDataRef.current) {
      setIsUpdating(true);
    } else {
      setLoading(true);
    }

    try {
      const result = await fetchFn(controller.signal);
      setData(result);
      hasDataRef.current = true;
      setLastUpdated(new Date());
      setError(null);
    } catch (e) {
      if (e.name !== 'AbortError') {
        setError('데이터 로딩 실패');
        console.warn('useAutoRefresh load failed', e);
      }
    } finally {
      setLoading(false);
      setIsUpdating(false);
      runningRef.current = false;
    }
  }, [fetchFn]);

  const scheduleNext = useCallback((delay = refreshMs) => {
    clearTimer();
    timerRef.current = setTimeout(async () => {
      if (!document.hidden && navigator.onLine) {
        await load();
      }
      scheduleNext();
    }, delay);
  }, [clearTimer, load, refreshMs]);

  const refresh = useCallback(async () => {
    await load();
  }, [load]);

  useEffect(() => {
    const start = async () => {
      if (immediate) {
        await load();
      }
      scheduleNext();
    };
    start();

    const onVisibilityChange = async () => {
      const paused = document.hidden || !navigator.onLine;
      setIsPaused(paused);
      if (!paused) {
        await load();
        scheduleNext();
      } else {
        clearTimer();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onVisibilityChange);
    window.addEventListener('offline', onVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onVisibilityChange);
      window.removeEventListener('offline', onVisibilityChange);
      clearTimer();
      if (abortRef.current) abortRef.current.abort();
    };
  }, [immediate, load, scheduleNext, clearTimer]);

  // 포맷된 마지막 업데이트 시간
  const lastUpdatedText = lastUpdated
    ? new Intl.DateTimeFormat('ko-KR', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }).format(lastUpdated)
    : '-';

  return {
    data,
    loading,
    isUpdating,
    isPaused,
    error,
    lastUpdated,
    lastUpdatedText,
    refresh,
    setData,
  };
}

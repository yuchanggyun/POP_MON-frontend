// app/(protected)/pop/_meta-crud/debounce.ts
// SearchBar 자동조회용 디바운스 — 순수 유틸(React 무관)이라 vitest로 직접 검증한다.
export interface Debounced {
  /** 호출 예약 — 이전 예약은 취소되고 delay 후 1회만 실행. */
  call: () => void;
  /** 예약 취소. */
  cancel: () => void;
  /** 예약이 있으면 즉시 실행(타이머 비움), 없으면 아무 것도 안 함. */
  flush: () => void;
}

export function createDebounced(fn: () => void, delayMs: number): Debounced {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
  return {
    call: () => {
      cancel();
      timer = setTimeout(() => {
        timer = null;
        fn();
      }, delayMs);
    },
    cancel,
    flush: () => {
      if (timer === null) return;
      cancel();
      fn();
    },
  };
}

// app/(protected)/pop/_meta-crud/debounce.test.ts
// SearchBar 자동조회 디바운스 순수 유틸 검증 (vitest fake timers).
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { createDebounced } from "./debounce.ts";

test("createDebounced: 마지막 호출 후 delay 경과 시 1회만 실행", () => {
  vi.useFakeTimers();
  let n = 0;
  const d = createDebounced(() => n++, 300);
  d.call();
  d.call();
  vi.advanceTimersByTime(299);
  assert.equal(n, 0);
  vi.advanceTimersByTime(1);
  assert.equal(n, 1);
  vi.useRealTimers();
});

test("createDebounced: cancel 하면 실행되지 않는다", () => {
  vi.useFakeTimers();
  let n = 0;
  const d = createDebounced(() => n++, 300);
  d.call();
  d.cancel();
  vi.advanceTimersByTime(1000);
  assert.equal(n, 0);
  vi.useRealTimers();
});

test("createDebounced: flush 는 대기 중일 때만 즉시 실행하고 타이머를 비운다", () => {
  vi.useFakeTimers();
  let n = 0;
  const d = createDebounced(() => n++, 300);
  d.flush();
  assert.equal(n, 0);
  d.call();
  d.flush();
  assert.equal(n, 1);
  vi.advanceTimersByTime(1000);
  assert.equal(n, 1);
  vi.useRealTimers();
});

// app/(protected)/monit/waiting/_lib/format.test.ts
// 공용 포맷터 검증 (node:test — 프론트 패키지에 jest 없음).
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatYmd } from "./format.ts";

test("formatYmd: yyyymmdd → YY-MM-DD", () => {
  assert.equal(formatYmd("20260714"), "26-07-14");
  assert.equal(formatYmd("20251231"), "25-12-31");
});

test("formatYmd: null이면 '-', 빈문자·형식 불일치는 원문 유지", () => {
  assert.equal(formatYmd(null), "-");
  assert.equal(formatYmd(""), ""); // 원본 동작 보존 — 빈문자는 ?? 통과로 "" 반환
  assert.equal(formatYmd("2026-07-14"), "2026-07-14");
  assert.equal(formatYmd("abc"), "abc");
});

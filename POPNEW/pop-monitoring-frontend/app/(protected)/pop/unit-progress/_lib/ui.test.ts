// node:test — 프론트 패키지에 jest 없음 (proc-flow-manage ui.test.ts 관례)
import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtMin, fmtAt, monthToYyyymm, STATUS_META } from "./ui.ts";

test("fmtMin: 분 → 'N시간 N분' (null → '–')", () => {
  assert.equal(fmtMin(540), "9시간 0분");
  assert.equal(fmtMin(125), "2시간 5분");
  assert.equal(fmtMin(45), "45분");
  assert.equal(fmtMin(0), "0분");
  assert.equal(fmtMin(null), "–");
});

test("fmtAt: 'YYYYMMDD HH:MM' → 'YYYY-MM-DD HH:MM' (null/비정형 → '–')", () => {
  assert.equal(fmtAt("20260701 08:00"), "2026-07-01 08:00");
  assert.equal(fmtAt("20260701"), "2026-07-01");
  assert.equal(fmtAt(null), "–");
  assert.equal(fmtAt(""), "–");
});

test("monthToYyyymm: input[type=month] 'YYYY-MM' → 'YYYYMM'", () => {
  assert.equal(monthToYyyymm("2026-07"), "202607");
  assert.equal(monthToYyyymm(""), "");
});

test("STATUS_META: 4상태 라벨·색", () => {
  assert.equal(STATUS_META.done.label, "작업완료");
  assert.equal(STATUS_META.working.label, "작업중");
  assert.equal(STATUS_META.error.label, "공정이상");
  assert.equal(STATUS_META.idle.label, "미진행");
});

// app/(protected)/pop/proc-flow-manage/_lib/ui.test.ts
// 재설계 파생 순수함수 검증 (node:test — 프론트 패키지에 jest 없음).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRate, rowProgress, shortDate, parseCell } from "./ui.ts";

test("parseRate: 'NN.NN%' 파싱 + tone 경계(60)", () => {
  assert.deepEqual(parseRate("35.71%"), { pct: 36, tone: "mid" });
  assert.deepEqual(parseRate("86.00%"), { pct: 86, tone: "high" });
  assert.deepEqual(parseRate("60.00%"), { pct: 60, tone: "high" });
  assert.deepEqual(parseRate(""), { pct: 0, tone: "mid" });
  assert.deepEqual(parseRate(null), { pct: 0, tone: "mid" });
});

test("rowProgress: 완료/전체 집계(빈 셀 제외)", () => {
  const vals = ["완료 / 20260119\n\nBP_a", "미완 /\n\nBP_b", "완료 / 20260128\n\nBP_c", "", null];
  assert.deepEqual(rowProgress(vals), { done: 2, total: 3, pct: 67 });
  assert.deepEqual(rowProgress([]), { done: 0, total: 0, pct: 0 });
  assert.deepEqual(rowProgress(["", "  "]), { done: 0, total: 0, pct: 0 });
});

test("shortDate: 8자리→MM-DD, 그 외 원문", () => {
  assert.equal(shortDate("20260119"), "01-19");
  assert.equal(shortDate("  20260128 "), "01-28");
  assert.equal(shortDate(""), "");
  assert.equal(shortDate(null), "");
});

test("parseCell: 완료/미완/빈 셀 파싱 + 공정명 유지", () => {
  assert.deepEqual(parseCell("완료 / 20260119\n\nBP_드라이브유닛조립"), {
    done: true, date: "01-19", proc: "BP_드라이브유닛조립",
  });
  assert.deepEqual(parseCell("미완 /        \n\nBP_샤시개조"), {
    done: false, date: "", proc: "BP_샤시개조",
  });
  assert.deepEqual(parseCell(""), { done: false, date: "", proc: "" });
  assert.deepEqual(parseCell(null), { done: false, date: "", proc: "" });
});

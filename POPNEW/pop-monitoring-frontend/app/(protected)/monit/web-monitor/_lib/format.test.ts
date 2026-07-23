import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtErrRate, fmtMs } from "./format";

test("fmtErrRate: 0요청이면 0%", () => {
  assert.equal(fmtErrRate(0, 0), "0.0%");
});

test("fmtErrRate: 에러율 백분율", () => {
  assert.equal(fmtErrRate(200, 4), "2.0%");
});

test("fmtMs: 1000ms 이상은 s", () => {
  assert.equal(fmtMs(1500), "1.5s");
  assert.equal(fmtMs(320), "320ms");
});

// app/(protected)/monit/waiting/_lib/view.test.ts
// 뷰 파생 순수함수 검증 (node:test — 프론트 패키지에 jest 없음).
import { test } from "node:test";
import assert from "node:assert/strict";
import { badgeTier, buildView, computeColumnSpans } from "./view.ts";
import type { WaitingCardData, WaitingData } from "./types.ts";

test("badgeTier: 5/10/30 이상(≥) 경계 + 축약 라벨", () => {
  assert.equal(badgeTier(0).label, "5일 이내 대기");
  assert.equal(badgeTier(4).label, "5일 이내 대기");
  assert.equal(badgeTier(5).label, "5일↑ 정체");
  assert.equal(badgeTier(9).label, "5일↑ 정체");
  assert.equal(badgeTier(10).label, "10일↑ 정체");
  assert.equal(badgeTier(29).label, "10일↑ 정체");
  assert.equal(badgeTier(30).label, "30일↑ 정체");
  assert.equal(badgeTier(null).label, "기준일 없음");
});

test("badgeTier: 정체색 토큰 (좌측 바 barClass / 숫자·문구 textClass)", () => {
  assert.equal(badgeTier(30).barClass, "bg-red-500");
  assert.equal(badgeTier(30).textClass, "text-red-700");
  assert.equal(badgeTier(10).barClass, "bg-amber-500");
  assert.equal(badgeTier(10).textClass, "text-amber-700");
  assert.equal(badgeTier(5).barClass, "bg-sky-400");
  assert.equal(badgeTier(5).textClass, "text-sky-700");
  assert.equal(badgeTier(4).barClass, "bg-slate-300");
  assert.equal(badgeTier(4).textClass, "text-slate-600");
  assert.equal(badgeTier(null).barClass, "bg-slate-200");
  assert.equal(badgeTier(null).textClass, "text-slate-400");
});

const card = (over: Partial<WaitingCardData>): WaitingCardData => ({
  prodPlanSeq: 1, prodPlanNo: "P1", modelName: "EAP70", serialNo: "#001",
  itemName: "POWER CELL ASSY", procLocSeq: 10, procSeq: 100, procName: "밸브조립",
  workStatusName: "미진행", procError: false, plannedQty: 1, completedQty: 0,
  lastWorkDate: null, lastWorkProcName: null, startDate: "20260701",
  waitingDays: 7,
  ...over,
});

const data = (): WaitingData => ({
  factUnit: 4,
  generatedAt: "2026-07-13T00:00:00.000Z",
  locations: [
    { procLocSeq: 10, procLocName: "파워셀 조립", division: "asm" },
    { procLocSeq: 20, procLocName: "FE 제관", division: "fab" },
    { procLocSeq: 30, procLocName: "미지정", division: "unknown" },
  ],
  cards: [
    card({}),
    card({ prodPlanSeq: 2, procLocSeq: 20 }),
    card({ prodPlanSeq: 3, procLocSeq: 999 }), // 위치 미매칭
  ],
  carryover: null,
});

test("buildView(all): 부문 그룹핑 + 위치 미매칭 보존 + unknown 빈그룹 숨김", () => {
  const view = buildView(data(), "all");
  assert.deepEqual(view.groups.map((g) => g.key), ["fab", "asm"]);
  const asm = view.groups.find((g) => g.key === "asm");
  assert.equal(asm?.sections[0].cards.length, 1);
  assert.equal(view.unmatched.length, 1);
  assert.equal(view.totalCount, 3);
});

test("buildView(fab): 제관만 — asm 그룹 제외, unmatched는 항상 보존", () => {
  const view = buildView(data(), "fab");
  assert.deepEqual(view.groups.map((g) => g.key), ["fab"]);
  assert.equal(view.totalCount, 2); // fab 1 + unmatched 1
});

test("buildView: unknown 위치에 카드가 있으면 '기타' 그룹으로 노출", () => {
  const d = data();
  d.cards.push(card({ prodPlanSeq: 4, procLocSeq: 30 }));
  const view = buildView(d, "all");
  assert.deepEqual(view.groups.map((g) => g.key), ["fab", "asm", "unknown"]);
});

test("computeColumnSpans: 건수 비례 분배, 합=totalCols, 최소 1칸 (조립 119:49 → 5:2)", () => {
  assert.deepEqual(computeColumnSpans([119, 49], 7), [5, 2]);
});

test("computeColumnSpans: 섹션 수 == 칸 수면 전부 1칸 (기타 7위치)", () => {
  assert.deepEqual(computeColumnSpans([153, 337, 1, 0, 0, 0, 0], 7), [1, 1, 1, 1, 1, 1, 1]);
});

test("computeColumnSpans: 전부 0건이면 균등 분배 (빈 화면 안정)", () => {
  assert.deepEqual(computeColumnSpans([0, 0], 7), [4, 3]);
});

test("computeColumnSpans: 단일 섹션은 전체 칸", () => {
  assert.deepEqual(computeColumnSpans([10], 7), [7]);
});

test("computeColumnSpans: 섹션이 칸보다 많으면 전부 1칸 (합=섹션 수)", () => {
  const spans = computeColumnSpans([5, 5, 5, 5, 5, 5, 5, 5], 7);
  assert.deepEqual(spans, [1, 1, 1, 1, 1, 1, 1, 1]);
});

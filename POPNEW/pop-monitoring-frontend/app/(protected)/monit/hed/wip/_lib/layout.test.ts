// app/(protected)/monit/hed/wip/_lib/layout.test.ts
// 배치 순수함수 검증 (node:test — 프론트 패키지에 jest 없음).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBoard } from "./layout.ts";
import type { WipLayout } from "../_config/types.ts";
import type { WipData, WipUnit } from "./types.ts";
import { CP_LAYOUT } from "../_config/cpLayout.ts";
import { FE_LAYOUT } from "../_config/feLayout.ts";
import { AT_LAYOUT } from "../_config/atLayout.ts";

const LAYOUT: WipLayout = {
  cols: 4,
  rows: 1,
  slots: [
    { key: "a", title: "A공정", procLocSeqs: [10], gridArea: "1 / 1 / 2 / 2", accent: "#111", tint: "#eee" },
    { key: "merged", title: "기타공정", procLocSeqs: [20, 21], gridArea: "1 / 2 / 2 / 3", accent: "#222", tint: "#ddd" },
    { key: "empty", title: "빈공정", procLocSeqs: [99], gridArea: "1 / 3 / 2 / 4", accent: "#333", tint: "#ccc" },
  ],
};

const unit = (prodPlanSeq: number, staleDays: number, fossil = false): WipUnit => ({
  prodPlanSeq, model: "M", serialNo: String(prodPlanSeq), lastActDate: "20260716", staleDays, fossil,
});

const data = (locations: WipData["locations"]): WipData => ({
  bu: "fe", bizUnit: 2, factUnit: 3, generatedAt: "2026-07-16T00:00:00.000Z",
  summary: { liveUnits: 0, fossilUnits: 0, unmappedUnits: 0 },
  locations,
});

test("슬롯 배치: procLocSeq로 수용, 통합칸은 복수 위치를 합침", () => {
  const b = buildBoard(LAYOUT, data([
    { procLocSeq: 10, procLocName: "FE_A", group: "assembly", units: [unit(1, 5)] },
    { procLocSeq: 20, procLocName: "FE_B", group: "assembly", units: [unit(2, 9)] },
    { procLocSeq: 21, procLocName: "FE_C", group: "assembly", units: [unit(3, 7)] },
  ]), false);
  assert.equal(b.slots.length, 3);
  assert.deepEqual(b.slots[0].units.map((u) => u.prodPlanSeq), [1]);
  // 통합칸: 20·21의 카드가 한 칸에, staleDays DESC 유지
  assert.deepEqual(b.slots[1].units.map((u) => u.prodPlanSeq), [2, 3]);
  assert.equal(b.others.length, 0);
});

test("통합칸 정렬: 여러 위치를 합쳐도 staleDays DESC (단순 이어붙이기 아님)", () => {
  // 위치별로는 각각 DESC지만 서로 교차 — CP '기타공정'(5개 위치 통합)의 실제 조건
  const b = buildBoard(LAYOUT, data([
    { procLocSeq: 20, procLocName: "FE_B", group: "assembly", units: [unit(1, 9), unit(2, 3)] },
    { procLocSeq: 21, procLocName: "FE_C", group: "assembly", units: [unit(3, 7), unit(4, 5)] },
  ]), false);
  // 이어붙이면 [9,3,7,5] — 병합되면 [9,7,5,3]
  assert.deepEqual(b.slots[1].units.map((u) => u.staleDays), [9, 7, 5, 3]);
});

test("통합칸 화석: live·fossil 각 그룹 내에서도 staleDays DESC", () => {
  const b = buildBoard(LAYOUT, data([
    { procLocSeq: 20, procLocName: "FE_B", group: "assembly", units: [unit(1, 200, true), unit(2, 3)] },
    { procLocSeq: 21, procLocName: "FE_C", group: "assembly", units: [unit(3, 300, true), unit(4, 8)] },
  ]), true);
  // live(8, 3) 먼저 각각 DESC, 이어서 fossil(300, 200) DESC
  assert.deepEqual(b.slots[1].units.map((u) => u.staleDays), [8, 3, 300, 200]);
});

test("빈 슬롯 유지: 재공 0이어도 슬롯은 남는다(레이아웃 형태 보존)", () => {
  const b = buildBoard(LAYOUT, data([]), false);
  assert.equal(b.slots.length, 3);
  assert.equal(b.slots[2].units.length, 0);
  assert.equal(b.shownUnits, 0);
});

test("기타밴드: 맵 밖 위치만, 재공 0인 위치는 제외", () => {
  const b = buildBoard(LAYOUT, data([
    { procLocSeq: 10, procLocName: "FE_A", group: "assembly", units: [unit(1, 5)] },
    { procLocSeq: 77, procLocName: "FE_제관", group: "jegwan", units: [unit(4, 3)] },
    { procLocSeq: 78, procLocName: "FE_빈위치", group: "assembly", units: [] },
  ]), false);
  assert.deepEqual(b.others.map((o) => o.procLocSeq), [77]);
  assert.deepEqual(b.others[0].units.map((u) => u.prodPlanSeq), [4]);
});

test("화석: 토글 OFF면 숨김, ON이면 칸 말미(live 먼저)", () => {
  const locs: WipData["locations"] = [
    { procLocSeq: 10, procLocName: "FE_A", group: "assembly", units: [unit(1, 100, true), unit(2, 5)] },
  ];
  const off = buildBoard(LAYOUT, data(locs), false);
  assert.deepEqual(off.slots[0].units.map((u) => u.prodPlanSeq), [2]);
  assert.equal(off.fossilCount, 1);
  assert.equal(off.shownUnits, 1);

  const on = buildBoard(LAYOUT, data(locs), true);
  // live(2) 먼저, fossil(1) 말미
  assert.deepEqual(on.slots[0].units.map((u) => u.prodPlanSeq), [2, 1]);
  assert.equal(on.shownUnits, 2);
});

test("화석은 기타밴드에도 동일 규칙 적용 + fossilCount는 맵 밖 화석도 포함(사업부 전체)", () => {
  const locs: WipData["locations"] = [
    { procLocSeq: 77, procLocName: "FE_제관", group: "jegwan", units: [unit(5, 90, true), unit(6, 2)] },
  ];
  const off = buildBoard(LAYOUT, data(locs), false);
  assert.deepEqual(off.others[0].units.map((u) => u.prodPlanSeq), [6]);
  // 토글 라벨 수치는 맵 밖 위치의 화석도 세어야 한다
  assert.equal(off.fossilCount, 1);
  const on = buildBoard(LAYOUT, data(locs), true);
  assert.deepEqual(on.others[0].units.map((u) => u.prodPlanSeq), [6, 5]);
});

test("데이터 유실 0: 슬롯 + 기타 = 표시 대상 전체", () => {
  const b = buildBoard(LAYOUT, data([
    { procLocSeq: 10, procLocName: "FE_A", group: "assembly", units: [unit(1, 5), unit(2, 4)] },
    { procLocSeq: 20, procLocName: "FE_B", group: "assembly", units: [unit(3, 3)] },
    { procLocSeq: 77, procLocName: "FE_제관", group: "jegwan", units: [unit(4, 2)] },
  ]), false);
  const inSlots = b.slots.reduce((s, x) => s + x.units.length, 0);
  const inOthers = b.others.reduce((s, x) => s + x.units.length, 0);
  assert.equal(inSlots + inOthers, 4);
  assert.equal(b.shownUnits, 4);
});

test("data가 null이면 빈 슬롯 보드", () => {
  const b = buildBoard(LAYOUT, null, false);
  assert.equal(b.slots.length, 3);
  assert.equal(b.others.length, 0);
  assert.equal(b.shownUnits, 0);
  assert.equal(b.fossilCount, 0);
});

// 실 레이아웃 3종의 procLocSeq 중복 배정 가드 — 이전에 커밋되지 않았던 게이트 스크립트의 테스트 가능한 절반.
for (const [name, L] of [
  ["CP", CP_LAYOUT],
  ["FE", FE_LAYOUT],
  ["AT", AT_LAYOUT],
] as const) {
  test(`${name} 레이아웃: procLocSeq 중복 배정 0`, () => {
    const all = L.slots.flatMap((s) => s.procLocSeqs);
    assert.equal(all.length, new Set(all).size);
  });
}

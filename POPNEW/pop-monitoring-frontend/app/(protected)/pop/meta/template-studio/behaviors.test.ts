// app/(protected)/pop/meta/template-studio/behaviors.test.ts
// 계보 필터·복제명 순수함수 검증 (vitest + node:assert — 프론트 패키지 관용구).
import { test } from "vitest";
import assert from "node:assert/strict";
import {
  defaultCloneName,
  filterGroups,
  isDuplicateName,
  type StudioTemplateGroup,
} from "./behaviors.ts";

const v = (templateSeq: number, templateName: string, version = 1) => ({
  templateSeq,
  templateName,
  version,
  status: "A",
  sourceSeq: null,
  planCount: 0,
  startedPlanCount: 0,
});
const GROUPS: StudioTemplateGroup[] = [
  { rootSeq: 1, latestVersion: 2, versions: [v(12, "굴삭기_24.04 [v2]", 2), v(1, "굴삭기_24.04")] },
  { rootSeq: 2, latestVersion: 1, versions: [v(2, "ESSV_24.06")] },
  { rootSeq: 3, latestVersion: 1, versions: [v(3, "BOOMPUMP_2411")] },
];

test("filterGroups: 빈/공백 키워드는 전체 반환(동일 참조)", () => {
  assert.equal(filterGroups(GROUPS, ""), GROUPS);
  assert.equal(filterGroups(GROUPS, "   "), GROUPS);
});

test("filterGroups: 대소문자 무시 부분일치", () => {
  assert.deepEqual(filterGroups(GROUPS, "essv").map((g) => g.rootSeq), [2]);
  assert.deepEqual(filterGroups(GROUPS, "24").map((g) => g.rootSeq), [1, 2, 3]);
});

test("filterGroups: 계보 안 어느 버전이든 일치하면 계보 전체 유지", () => {
  const r = filterGroups(GROUPS, "[v2]");
  assert.deepEqual(r.map((g) => g.rootSeq), [1]);
  assert.equal(r[0].versions.length, 2);
});

test("filterGroups: ERP 관용 와일드카드 %·*는 무시(전체/부분일치)", () => {
  assert.equal(filterGroups(GROUPS, "%"), GROUPS);
  assert.equal(filterGroups(GROUPS, "*"), GROUPS);
  assert.deepEqual(filterGroups(GROUPS, "%essv%").map((g) => g.rootSeq), [2]);
  assert.deepEqual(filterGroups(GROUPS, "boom*").map((g) => g.rootSeq), [3]);
});

test("filterGroups: 0건이면 빈 배열", () => {
  assert.deepEqual(filterGroups(GROUPS, "없는이름"), []);
});

test("defaultCloneName: 원본명 + ' (복제)'", () => {
  assert.equal(defaultCloneName("ESSV_24.06"), "ESSV_24.06 (복제)");
  assert.equal(defaultCloneName("굴삭기_24.04 [v2]"), "굴삭기_24.04 [v2] (복제)");
});

test("isDuplicateName: trim·대소문자 무시로 어떤 버전 이름과든 일치하면 true", () => {
  assert.equal(isDuplicateName(GROUPS, " essv_24.06 "), true);
  assert.equal(isDuplicateName(GROUPS, "굴삭기_24.04"), true);
  assert.equal(isDuplicateName(GROUPS, "ESSV_24.06 (복제)"), false);
  assert.equal(isDuplicateName(GROUPS, ""), false);
});

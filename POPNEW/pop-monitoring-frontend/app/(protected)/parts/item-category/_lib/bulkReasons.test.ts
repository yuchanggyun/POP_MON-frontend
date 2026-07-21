// app/(protected)/parts/item-category/_lib/bulkReasons.test.ts
// 일괄등록 실패 사유 그룹핑 검증 (node:test — 프론트 _lib 관례).
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupBulkErrors } from "./bulkReasons.ts";

const err = (line: number, itemNo: string, categoryCode: string, reason: string) =>
  ({ line, itemNo, categoryCode, reason });

test("빈 입력이면 빈 배열", () => {
  assert.deepEqual(groupBulkErrors([]), []);
});

test("사유별로 묶고 건수를 센다", () => {
  const groups = groupBulkErrors([
    err(2, "A", "C", "코드없음"),
    err(3, "B", "D", "코드없음"),
    err(4, "3057.1", "D", "품번없음"),
  ]);
  const byReason = Object.fromEntries(groups.map((g) => [g.reason, g.count]));
  assert.equal(byReason["코드없음"], 2);
  assert.equal(byReason["품번없음"], 1);
});

test("코드없음 그룹의 cause에 실제 누락 코드가 중복제거·정렬되어 들어간다", () => {
  const groups = groupBulkErrors([
    err(2, "A", "E", "코드없음"),
    err(3, "B", "C", "코드없음"),
    err(4, "C", "C", "코드없음"), // C 중복
    err(5, "D", "B", "코드없음"),
  ]);
  const g = groups.find((x) => x.reason === "코드없음")!;
  assert.ok(g.cause.includes("B·C·E"), `cause=${g.cause}`);
  assert.ok(g.title.length > 0 && g.fix.length > 0);
});

test("건수 내림차순으로 정렬한다", () => {
  const groups = groupBulkErrors([
    err(2, "x", "C", "품번없음"),
    err(3, "y", "C", "코드없음"),
    err(4, "z", "D", "코드없음"),
    err(5, "w", "E", "코드없음"),
  ]);
  assert.equal(groups[0].reason, "코드없음"); // 3건
  assert.equal(groups[1].reason, "품번없음"); // 1건
});

test("정의되지 않은 사유는 폴백(title=원문, cause/fix 공란)", () => {
  const groups = groupBulkErrors([err(2, "x", "C", "이상한사유")]);
  assert.equal(groups[0].title, "이상한사유");
  assert.equal(groups[0].cause, "");
  assert.equal(groups[0].fix, "");
});

test("알려진 4개 사유에 title·fix 문구가 존재한다", () => {
  for (const reason of ["품번없음", "품번중복매칭", "파일내중복", "빈값"]) {
    const g = groupBulkErrors([err(2, "x", "C", reason)])[0];
    assert.ok(g.title.length > 0, `${reason} title`);
    assert.ok(g.fix.length > 0, `${reason} fix`);
  }
});

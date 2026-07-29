import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * UI 스펙의 필드명 ↔ 백엔드가 실제로 읽는 쿼리 파라미터명 대조.
 *
 * ★ 이름이 어긋나면 **400도 500도 나지 않는다.** 백엔드는 "미지정 = 조건 미적용"으로 보고
 *   조용히 전 건을 돌려준다 — 사용자는 "검색이 안 먹었다"고만 느낀다.
 *   타입 시스템이 못 잡는 경계(HTTP 쿼리스트링)라서 대조로 잡는다.
 *
 * ⚠ 백엔드 소스를 직접 읽는다. 백엔드에서 파라미터명을 바꾸면 이 테스트가 깨져야 정상이다
 *   — 그게 이 테스트의 목적이다(조용한 불일치 대신 붉은 테스트).
 */

const FE = path.join(__dirname, "..");
const BE = path.join(
  __dirname,
  "../../../../../pop-monitoring-backend/src/api/pd",
);

/** 화면 파일 → 그 엔드포인트의 입력을 읽는 백엔드 소스 */
const SCREENS: [screen: string, backendSources: string[]][] = [
  ["base/process/page.tsx", ["base-process/pd-base-process.controller.ts"]],
  ["base/proc-type/page.tsx", ["proc-type/pd-proc-type.service.ts"]],
  ["bom/list/page.tsx", ["bom/dto/query.dto.ts"]],
  ["bom/revers/page.tsx", ["bom/dto/query.dto.ts"]],
  ["bom/summarized/page.tsx", ["bom/dto/query.dto.ts"]],
  ["bom/summarized-evdm/page.tsx", ["bom/dto/query.dto.ts"]],
  ["bom/plan-order-qty/page.tsx", ["bom/dto/query.dto.ts"]],
  // 2003393(bom/summarized-ebom)은 정본이 ERP 웹 `:3000` `/ebom-summary` 라 PD 화면을 제거했다
  // (총괄 판정 2026-07-29 — handoff §14). 백엔드 엔드포인트는 테스트 자산으로 남아 있다.
  ["bom/authority/page.tsx", ["rou/pd-rou-misc.service.ts"]],
  ["rou/item-proc-type/page.tsx", ["rou/dto/rou.dto.ts"]],
  ["rou/item-proc-mat/page.tsx", ["rou/pd-rou-list.service.ts"]],
  ["rou/item-proc-wc/page.tsx", ["rou/pd-rou-list.service.ts"]],
  ["rou/fact-unit-item/page.tsx", ["rou/pd-rou-misc.service.ts"]],
  ["rou/wc-single/page.tsx", ["rou/pd-rou-misc.service.ts"]],
];

/** 백엔드가 읽는 이름: `q.xxx` 또는 `@Query('xxx')` */
function backendParams(sources: string[]): Set<string> {
  const names = new Set<string>();
  for (const f of sources) {
    const src = readFileSync(path.join(BE, f), "utf8");
    for (const m of src.matchAll(/\bq\.([A-Za-z_][A-Za-z0-9_]*)/g)) names.add(m[1]);
    for (const m of src.matchAll(/@Query\('([^']+)'\)/g)) names.add(m[1]);
  }
  return names;
}

/** 화면 스펙이 선언한 필드: `{ name: "xxx"` */
function uiFields(screen: string): string[] {
  const src = readFileSync(path.join(FE, screen), "utf8");
  return [...src.matchAll(/\{\s*name:\s*"([^"]+)"/g)].map((m) => m[1]);
}

describe("PD 화면 입력 계약", () => {
  it.each(SCREENS)("%s 의 필드는 전부 백엔드가 읽는 이름이다", (screen, sources) => {
    const accepted = backendParams(sources);
    const fields = uiFields(screen);

    // 표본이 비면 테스트가 공허 통과한다 — 필드가 하나는 있어야 한다
    expect(fields.length).toBeGreaterThan(0);
    expect(accepted.size).toBeGreaterThan(0);

    const unknown = fields.filter((f) => !accepted.has(f));
    expect(unknown, `백엔드가 읽지 않는 필드: ${unknown.join(", ")}`).toEqual([]);
  });
});

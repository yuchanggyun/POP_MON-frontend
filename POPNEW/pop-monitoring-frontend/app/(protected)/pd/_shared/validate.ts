// app/(protected)/pd/_shared/validate.ts
// 조회 전 입력 검증. 백엔드도 400으로 막지만, 왕복 전에 알려주는 편이 낫다.
//
// ★ 여기서 막는 것은 **사용자 오류 안내**이지 보안 경계가 아니다.
//   진짜 경계는 백엔드 DTO(queryText/queryInt/queryDecimal)다 — 이 파일을 우회해도 그쪽이 막는다.

import type { FieldSpec, ScreenSpec } from "./types";

/** 값이 있다고 볼 것인가. 공백만 있는 입력은 없는 것으로 본다(SP에 ' '를 보내면 조건이 어긋난다). */
function filled(v: string | undefined): boolean {
  return (v ?? "").trim().length > 0;
}

/** required 인데 비어 있는 필드들 */
export function missingRequired(
  fields: readonly FieldSpec[],
  values: Record<string, string>,
): FieldSpec[] {
  return fields.filter((f) => f.required && !filled(values[f.name]));
}

/**
 * requireAnyOf 충족 여부.
 * 조건 목록이 비어 있으면(= 제약 없음) 항상 통과다 — 제약을 안 건 화면까지 막으면 안 된다.
 */
export function requireAnyOfSatisfied(
  spec: Pick<ScreenSpec, "requireAnyOf">,
  values: Record<string, string>,
): boolean {
  const names = spec.requireAnyOf ?? [];
  if (names.length === 0) return true;
  return names.some((n) => filled(values[n]));
}

/** 실제 전송할 쿼리스트링. 빈 값은 아예 싣지 않는다(백엔드가 미지정=조건 미적용으로 해석). */
export function buildParams(
  fields: readonly FieldSpec[],
  values: Record<string, string>,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const f of fields) {
    const v = (values[f.name] ?? "").trim();
    if (v) params.set(f.name, v);
  }
  return params;
}

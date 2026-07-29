// app/(protected)/pd/_shared/format.ts
// 셀 값 → 표시 문자열.

/**
 * ★ 날짜는 `new Date()`로 파싱하지 않는다.
 *   SP의 `datetime`은 JSON 직렬화에서 `2026-07-29T00:00:00.000Z`(UTC)로 오는데,
 *   이를 `new Date().toLocaleDateString()`으로 찍으면 KST(+9)에서 **날짜가 하루 밀린다**.
 *   (BOMHub 투입준비 트래커에서 실제로 겪은 결함이다.)
 *   → 문자열을 그대로 잘라 쓴다. 변환하지 않으면 밀릴 일도 없다.
 */
const ISO_DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}):\d{2}/;

export function formatCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "Y" : "";
  if (typeof v === "string") {
    const m = ISO_DATETIME.exec(v);
    if (m) return m[2] === "00:00" ? m[1] : `${m[1]} ${m[2]}`;
    return v;
  }
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  return "";
}

/** 행수 등 카운트 표시용. 숫자 셀 값에는 쓰지 않는다(ID에 천단위 구분자가 붙으면 오독한다). */
export function formatCount(n: number): string {
  return n.toLocaleString("ko-KR");
}

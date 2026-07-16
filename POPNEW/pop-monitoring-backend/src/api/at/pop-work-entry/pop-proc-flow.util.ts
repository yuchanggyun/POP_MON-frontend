/**
 * 공정흐름별 완료확인 독립화면(PgmSeq 2003812) — 사양구조/기종 lookup 정규화.
 * 스펙: docs/superpowers/specs/2026-07-07-pop-proc-flow-status-web-design.md §2.2
 * 이름 미등록(_TDAUMinor 미매칭) 행은 seq 문자열로 노출한다(숨기면 해당 실적 조회 불가).
 */
export interface PopLookupItem {
  seq: number;
  name: string;
}

export interface PopLookupDbRow {
  Seq: number;
  Name: string | null;
}

export function toLookupItem(row: PopLookupDbRow): PopLookupItem {
  const name = (row.Name ?? '').trim();
  return { seq: row.Seq, name: name !== '' ? name : String(row.Seq) };
}

/**
 * 조회월 범위(YYYYMM)가 역전인지. 한쪽만 지정하면 SP가 반대편을 최근 1년 윈도우로
 * 폴백하므로 역전 판정 대상이 아니다. 고정폭 YYYYMM이라 문자열 비교로 충분하다.
 */
export function isYmRangeInverted(fromYm?: string, toYm?: string): boolean {
  return Boolean(fromYm && toYm && fromYm > toYm);
}

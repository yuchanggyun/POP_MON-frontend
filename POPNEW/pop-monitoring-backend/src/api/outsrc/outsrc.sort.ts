/**
 * 외주 화면의 목록 정렬 — **기종 → 호기** 순.
 *
 * 왜 따로 두는가: 좌측 작업지시 표와 진행현황 표가 **같은 순서**여야 한다.
 * 한쪽만 고치면 두 화면을 오가는 현장이 같은 호기를 다른 자리에서 찾게 된다.
 *
 * ★ 호기는 **숫자로 비교**한다. 컬럼이 `nvarchar(50)` 이라 사전식으로 두면
 *   `1042` 가 `92` 보다 앞에 온다. 지금 값은 `0092` 처럼 4자리로 채워져 있어
 *   사전식이 우연히 맞지만, 자릿수가 섞이는 순간 조용히 어긋난다 —
 *   자리 채움에 기대지 않는다. 숫자로 못 읽는 값은 뒤로 보내고 사전식으로 정렬한다.
 *
 * 정렬 자체는 SQL 이 아니라 여기서 한다. 목록 조회는 `pop-virt-work-entry` 의
 * **공용** repository 를 쓰는데, 그 `ORDER BY` 를 바꾸면 사내 가상작업지시 화면의
 * 순서까지 함께 바뀐다(설계 §6.1 — 외주 전용 추가만 허용).
 */

/** 호기를 숫자로 읽는다. 못 읽으면 null */
export function serialNum(v: unknown): number | null {
  const t = String(v ?? '').trim();
  if (!t) return null;
  return /^\d+$/.test(t) ? Number(t) : null;
}

export interface ModelSerialRow {
  ModelName?: unknown;
  SerialNo?: unknown;
  VirtOrderSeq?: unknown;
}

/**
 * 기종 → 호기 → 지시번호.
 *
 * 마지막 지시번호 비교는 **동점을 없애기 위한 것**이다. 같은 기종·호기가 둘 이상일 때
 * (재발행 등) 순서가 조회할 때마다 달라지면 화면이 흔들린다.
 */
export function compareByModelSerial(a: ModelSerialRow, b: ModelSerialRow): number {
  const ma = String(a.ModelName ?? '');
  const mb = String(b.ModelName ?? '');
  if (ma !== mb) return ma.localeCompare(mb, 'ko');

  const na = serialNum(a.SerialNo);
  const nb = serialNum(b.SerialNo);
  if (na !== null && nb !== null) {
    if (na !== nb) return na - nb;
  } else if (na !== null) {
    return -1; // 숫자로 읽히는 쪽이 앞
  } else if (nb !== null) {
    return 1;
  } else {
    const sa = String(a.SerialNo ?? '');
    const sb = String(b.SerialNo ?? '');
    if (sa !== sb) return sa.localeCompare(sb, 'ko');
  }

  return Number(a.VirtOrderSeq ?? 0) - Number(b.VirtOrderSeq ?? 0);
}

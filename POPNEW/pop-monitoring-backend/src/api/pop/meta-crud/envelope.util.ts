const XML_ESC: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

function escapeXml(v: unknown): string {
  return String(v).replace(/[&<>"']/g, (c) => XML_ESC[c]);
}

function rowXml(fields: Record<string, unknown>): string {
  return Object.entries(fields)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
}

export function buildQueryEnvelope(
  fields: Record<string, unknown>,
  dataBlock = 'DataBlock1',
): string {
  return `<ROOT><${dataBlock}>${rowXml(fields)}</${dataBlock}></ROOT>`;
}

/**
 * 행별 CommonHeader(WorkingTag/IDX_NO/DataSeq/Selected/Status/Result/ROW_IDX) 기본값 병합, 행 값 우선.
 * IDX_NO=i+1(전체 1-based), ROW_IDX=i(0-based) — work-entry 검증 규약
 * (pop-work-entry.write.util.ts, NET-ZERO ×4 실검증 통과) 준거.
 *
 * ★ DataSeq는 **WorkingTag 그룹 내 1-based**다 (2026-07-28 정정, QA R01 #2 / ARCH-01).
 *
 *   왜: ERP 채번 SP `_SCOMCreateSeq`는 직전 MaxSeq를 반환하고 요청한 @Count만큼만 예약한다
 *   (`SET MaxSeq = @Seq + @WorkCount; RETURN @Seq`). Check SP는 그 위에
 *   `SET key = @Seq + DataSeq WHERE WorkingTag='A'` 로 신규키를 만든다.
 *   @Count는 **A행 수**만 세므로, A행들의 DataSeq가 1..@Count 여야 예약 범위 안에 들어온다.
 *
 *   기존 구현은 DataSeq를 WorkingTag 무관 전체 인덱스(i+1)로 매겼다. 그래서
 *   `[U, A]` 저장 시 A행이 DataSeq=2를 받아 예약 범위(@Seq+1) 밖의 키로 INSERT되고,
 *   **다음 신규 저장에서 PK 충돌 → 500 → 롤백에 MaxSeq 갱신분이 묻혀 신규등록 영구 실패**로 이어진다.
 *   1차 저장은 200 OK로 성공하기 때문에 조회 테스트로는 절대 관측되지 않는다.
 *
 *   정본 근거: `evdm_SPDPOPProcTypeItemCheck` 주석에 원본 K-System 클라이언트가 실제로 보낸
 *   51행 봉투가 박제되어 있고, 거기서 `IDX_NO`는 전체 1-based인 반면
 *   `DataSeq`는 WorkingTag가 U→A로 바뀌는 지점에서 1로 재시작한다. (ARCH-01 §2.5)
 *   U/D행 DataSeq 소비자는 전수 조사 결과 0건이라 이 변경의 회귀 위험은 실증적으로 없다.
 *
 * ※ 행 값 우선(`...row`가 header를 덮음)은 **의도된 동작이며 반드시 유지**한다.
 *   체인 2단계(`input: 'previous'`)는 Check SP 출력행을 그대로 봉투에 싣는데,
 *   그 행들은 이미 temp 테이블의 확정 DataSeq를 갖고 있다. 엔진이 이를 덮으면 체인이 깨진다.
 */
export function buildWriteEnvelope(
  rows: readonly Record<string, unknown>[],
  dataBlock = 'DataBlock1',
): string {
  const seqByTag = new Map<string, number>();
  const blocks = rows
    .map((row, i) => {
      // row는 Record<string, unknown> — String()에 직접 넣으면 객체가 '[object Object]'로
      // 뭉개져 태그 그룹이 잘못 묶인다. 문자열만 태그로 인정하고 나머지는 기본값 'A'.
      const tag = typeof row.WorkingTag === 'string' ? row.WorkingTag : 'A';
      const tagSeq = (seqByTag.get(tag) ?? 0) + 1;
      seqByTag.set(tag, tagSeq);
      const header = {
        WorkingTag: tag,
        IDX_NO: i + 1,
        DataSeq: tagSeq,
        Selected: 1,
        Status: 0,
        Result: '',
        ROW_IDX: i,
      };
      return `<${dataBlock}>${rowXml({ ...header, ...row })}</${dataBlock}>`;
    })
    .join('');
  return `<ROOT>${blocks}</ROOT>`;
}

function formatYmd(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}

/** 체인 단계 간 전달용: Date→YYYYMMDD 문자열, null/undefined 필드 제거 */
export function recordsToRows(
  records: readonly Record<string, unknown>[],
): Record<string, unknown>[] {
  return records.map((rec) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      if (v === null || v === undefined) continue;
      out[k] = v instanceof Date ? formatYmd(v) : v;
    }
    return out;
  });
}

export function hasErrorRows(
  rows: readonly Record<string, unknown>[],
): boolean {
  return rows.some((r) => Number(r.Status ?? 0) !== 0);
}

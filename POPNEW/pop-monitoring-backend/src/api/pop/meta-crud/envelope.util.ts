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

/**
 * Check SP 출력행에 실패가 섞였는지 판정한다. `true`면 executor가 트랜잭션을 롤백한다.
 *
 * ★ **`Status !== 0` 전건 롤백은 의도된 계약이다. 완화하지 마라.** (ARCH-02 이슈2, 2026-07-28)
 *
 * `Status`는 `_SCOMMessage`가 `_TCAMessage.MessageClass`를 OUTPUT해 Check SP가 스탬프한 값이다.
 * `_TCAMinor` MajorSeq=71 실측: **71001=정보 / 71002=오류 / 71003=경고**.
 * 값이 갈리므로 "71003(경고)은 통과시켜야 원본과 같다"는 완화 요구가 나오기 쉬운데, **틀렸다**:
 *
 *  1. 클래스는 **메시지박스 아이콘 등급이지 흐름제어가 아니다.** 71003 안에
 *     "사용중인 데이타는 삭제할수 없습니다"(차단)와 "계속 진행하시겠습니까?"(확인)가 공존하고,
 *     71002에도 확인 문구가, 71001에도 차단 문구가 있다. 클래스로 분기하는 SP는 EVDM 전역 0건.
 *  2. 원본 K-WF가 **중단으로 박혀 있다** — `_TCAServiceMethodKWF` svc 3049/Method2의
 *     Check·Save 두 스텝 모두 `NextProcessType=135002(중단)`.
 *  3. **분기 필드가 스키마에 없다** — 원본 엔진은 "특정 Status만 통과"를 표현할 수 없다.
 *
 * 게다가 이 함수는 오류 처리기이면서 동시에 **채번 봉인**이다.
 * `_SCOMCreateSeq`는 `@Count = COUNT(A행 AND Status=0)`만 예약하는데 봉투의 DataSeq는
 * Status를 모른 채 매겨진다. Status!=0 행이 섞인 요청을 여기서 통째로 롤백하기 때문에
 * 예약 범위를 벗어난 키가 커밋에 도달하지 못한다. 완화하는 순간 그 갭이 라이브가 된다.
 *
 * → 사용자에게 사유를 알리는 일은 흐름이 아니라 **전달**에서 해결한다:
 *   `rows[].Result`를 그대로 노출하고, 프론트는 Status를 아이콘 등급으로만 쓴다.
 */
export function hasErrorRows(
  rows: readonly Record<string, unknown>[],
): boolean {
  return rows.some((r) => Number(r.Status ?? 0) !== 0);
}

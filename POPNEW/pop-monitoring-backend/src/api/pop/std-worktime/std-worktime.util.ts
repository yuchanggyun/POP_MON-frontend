import * as sql from 'mssql';

export const STD_WORKTIME_PGM_SEQ = 2003803;

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2003803 (POP 기종호기별 작업공수 조회_evdm)의 조회 체인 1종 +
 * 생산사업장 콤보(코드헬프 60001 — proc-type-work와 동일 SP, 재사용 아닌 파라미터 배선 복제).
 * (근거: .tmp/pop-web-batch1/briefs/pop-web-batch1-std-worktime-brief.md §A/§H.1)
 */
export const STD_WORKTIME_SP_WHITELIST = {
  // 본조회 — svc 2003127/MethodSeq46, .206 helptext로 표준 봉투형 시그니처 확정
  evdm_TPDPOPDBD_StdWorktimeReport: { serviceSeq: 2003127 },
  // 코드헬프 — 생산사업장(60001)
  _SCACodeHelpFactUnit: { codeHelpSeq: 60001 },
} as const;

export type StdWorktimeWhitelistedSp = keyof typeof STD_WORKTIME_SP_WHITELIST;

export function assertStdWorktimeSpWhitelisted(
  spName: string,
): asserts spName is StdWorktimeWhitelistedSp {
  if (!(spName in STD_WORKTIME_SP_WHITELIST)) {
    throw new Error(`SP not whitelisted (read-only gate): ${spName}`);
  }
}

/** K-System 표준 조회 봉투: <ROOT><DataBlock1>…</DataBlock1></ROOT> */
export function buildEnvelope(fields: Record<string, unknown>): string {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}

function escapeXml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * 브리프 F/H.1(a): 필터 결과 0건이면 SP의 동적 피벗 SQL 조립 로직이
 * `#ResultGrouped` 0행 케이스를 방어하지 않아 `@MaxRN`/`@MaxGroup`이 NULL이 되고,
 * 최종 `@sql`이 빈 문자열로 남아 `... + ' ORDER BY ProdPlanNo, ModelName, SerialNo '`만
 * 붙는 무효 SQL(SELECT 없는 ORDER BY)을 실행해 SQL Server 오류 156을 던진다(SP 자체 결함).
 * 이 오류는 "정상적으로 결과 없음"과 동치이므로 빈 배열로 흡수해야 한다(H.1 근거).
 */
export const STD_WORKTIME_ORDER_BY_SP156 = 156;

export function isStdWorktimeOrderBySp156Error(error: unknown): boolean {
  return (
    error instanceof sql.RequestError &&
    error.number === STD_WORKTIME_ORDER_BY_SP156
  );
}

/** 브리프 C표 원시 SP 출력 컬럼 (9컬럼 — 그리드 정의 10컬럼 중 TotWorkTime/StatusValue는 dead code로 미출력) */
export interface RawStdWorktimeRow {
  TemplateSeq: number;
  ProdPlanNo: string;
  ModelName: string | null;
  SerialNo: string | null;
  Process1: string | null;
  Process2: string | null;
  Process3: string | null;
  Process4: string | null;
  Process5: string | null;
}

export interface StdWorktimeRow {
  templateSeq: number;
  prodPlanNo: string;
  modelName: string;
  serialNo: string;
  process1: string | null;
  process2: string | null;
  process3: string | null;
  process4: string | null;
  process5: string | null;
}

/** 브리프 C표 원시 컬럼 → camelCase 매핑 (순수함수) */
export function mapStdWorktimeRow(raw: RawStdWorktimeRow): StdWorktimeRow {
  return {
    templateSeq: raw.TemplateSeq,
    prodPlanNo: raw.ProdPlanNo ?? '',
    modelName: raw.ModelName ?? '',
    serialNo: raw.SerialNo ?? '',
    process1: raw.Process1 ?? null,
    process2: raw.Process2 ?? null,
    process3: raw.Process3 ?? null,
    process4: raw.Process4 ?? null,
    process5: raw.Process5 ?? null,
  };
}

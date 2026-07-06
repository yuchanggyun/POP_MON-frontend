import { escapeXml } from 'src/common/utils/xml.util';

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2003741 (FrmPDPOPDailyWorkNewAt_evdm)의 조회 체인 5종만 등록.
 * 2026-07-06 .206:14233/evdm 소스 전수검사(임시테이블 외 INSERT/UPDATE/DELETE/MERGE 0건) 통과분.
 * 쓰기 SP(evdm_SPDNewPOPDailyWork* 등)는 사용자 승인 전까지 등록 금지
 * (설계: docs/superpowers/specs/2026-07-06-pop-work-entry-web-design.md §2.4).
 */
export const POP_WORK_ENTRY_SP_WHITELIST = {
  evdm_SPDPOPDailyWorkInit: { serviceSeq: 2003127 },
  evdm_SPDPOPDailyWorkProcLocAllQuery: { serviceSeq: 2003127 },
  evdm_SPDPOPDailyWorkModelSerialQuery: { serviceSeq: 2003127 },
  evdm_SPDPOPDailyWorkProcQuery_AT: { serviceSeq: 2003221 },
  evdm_SPDPOPDailyWorkerQry: { serviceSeq: 2003221 },
} as const;

export type PopWorkEntryWhitelistedSp =
  keyof typeof POP_WORK_ENTRY_SP_WHITELIST;

export const POP_WORK_ENTRY_PGM_SEQ = 2003741;
export const POP_WORK_ENTRY_DEFAULT_FACT_UNIT = 4; // ATT

export function assertPopSpWhitelisted(
  spName: string,
): asserts spName is PopWorkEntryWhitelistedSp {
  if (!(spName in POP_WORK_ENTRY_SP_WHITELIST)) {
    throw new Error(`SP not whitelisted (read-only gate): ${spName}`);
  }
}

/** K-System 표준 조회 봉투: <ROOT><DataBlock1>…</DataBlock1></ROOT> */
export function buildPopEnvelope(fields: Record<string, unknown>): string {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}

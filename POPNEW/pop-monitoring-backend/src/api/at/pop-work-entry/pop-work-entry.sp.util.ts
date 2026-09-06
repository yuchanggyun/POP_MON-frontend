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
  // 팝업: 부품목록(2003734) — svc 2003127/42, DML 0건 검사 통과 (popup_2003734.md)
  evdm_SPDPOPDailyWorkPBOMQuery: { serviceSeq: 2003127 },
  // 팝업: 공정흐름별 완료확인(2003812) — svc 2003127/48, 3결과셋, 영구 DML 0건 (popup_2003812.md)
  evdm_TPDPOPDailyWorkProcTypeWorkEndQuery: { serviceSeq: 2003127 },
  // 위 SP의 웹 전용 포크 + 월 범위(FromYm/ToYm). 원본과 동일 결과셋·DML 0건.
  // 빈 월범위 = 원본과 완전 등가 (2026-07-16 .206 3결과셋 대조 검증, sql/2026-07-16-*.sql)
  evdm_TPDPOPDailyWorkProcTypeWorkEndQuery_WEB: { serviceSeq: 2003127 },
  // 팝업: 공정이상입력(2003747) 이력 조회 — svc 2003221/63, DML 0건 (popup_2003747.md)
  evdm_SPDPOPProcErrorQuery: { serviceSeq: 2003221 },
  // 팝업: 시간수정(2003750) 단건 조회 — svc 2003221/64, DML 0건 (popup_2003750.md)
  evdm_SPDPOPWorkerInfoQry: { serviceSeq: 2003221 },
  // 팝업: 비가동입력(2003806) 초기 조회 — svc 2003279/1, DML 0건 (popup_2003806.md)
  evdm_SPDPOPDownTimeinitQuery: { serviceSeq: 2003279 },
  // 팝업: 멀티작업관리(2003759) 조회 3종 — svc 2003221/49·54·55, DML 0건 (popup_2003759.md)
  evdm_SPDNewPOPDailyMultiWorkerListQuery: { serviceSeq: 2003221 },
  evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery: { serviceSeq: 2003221 },
  evdm_SPDPOPDailyMultiWorkProcQuery: { serviceSeq: 2003221 },
  // 공정흐름진행관리(2003810) SS1 생산계획 — svc 2003282/1, 영구 DML 0건 (temp만, 스펙 §1.3)
  evdm_SPDPOPProdPlanModelSerialQuery: { serviceSeq: 2003282 },
  // 공정흐름진행관리(2003810) SS2 실적입력 — svc 2003282/2, 영구 DML 0건 (스펙 §1.7)
  evdm_SPDPOPProcTypeInfoChkQuery: { serviceSeq: 2003282 },
} as const;

export type PopWorkEntryWhitelistedSp =
  keyof typeof POP_WORK_ENTRY_SP_WHITELIST;

export const POP_WORK_ENTRY_PGM_SEQ = 2003741;
export const POP_WORK_ENTRY_DEFAULT_FACT_UNIT = 4; // ATT

/**
 * 사업부(FactUnit)별 생산부서 매핑 — 작업자 선택 목록 필터 (2026-07-07 요청:
 * "선택된 사업부의 생산 인원만"). 최근 1년 POP 실적의 작업자 부서 분포 실측 기반:
 *   CP(2): CP생산팀 19 (7,316건) + CP제관팀 852
 *   FE(3): FE생산팀 20 (9,805건) + FE제관팀 949
 *   ATT(4): AT생산팀 941 (7,863건)
 * ※ _TDADept.FactUnit은 신뢰 불가(AT생산팀=0) — 부서를 직접 지정한다. 조직개편 시 여기만 수정.
 */
export const POP_PRODUCTION_DEPTS: Record<number, readonly number[]> = {
  2: [19, 852],
  3: [20, 949],
  4: [941],
};

/**
 * 라인 전용 페이지 프로파일 (스펙 docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md §2).
 * 부서 실측: ERP-DB-MAIN / EVDM · 2026-09-05 12:05 · READ-ONLY
 *   19 CP생산팀 32(+파견 6) / 852 CP제관팀 4 / 20 FE생산팀 20 / 949 FE제관팀 7 / 941 AT생산팀 15 / 176 DR생산팀 18
 * zoneSource: 'terminal' = evdm_SPDPOPDailyWorkProcLocAllQuery(단말 매핑 2000301 파생)
 *             'location' = EVDM_TPDPOPLocation 직접 조회 (RD는 단말 매핑 0건 — ERP 등록 후 'terminal'로 전환)
 * 조직개편·ERP 등록 시 이 상수만 수정한다.
 *
 * zoneInclude/zoneExclude — 결함1 (2026-09-06 실측, ERP-DB-MAIN/EVDM · READ-ONLY):
 *   BizUnit=1(CP)의 EVDM_TPDPOPLocation에 제관 구역 8개 — 96 'CP_BP_제관'(09-05 14:00) +
 *   97~103 'CP_붐제관_{제관,로봇용접,수용접,교정마킹,가공,이송라인,쇼트하도}'(09-05 17:36).
 *   97~103은 단말 매핑(_TDAUMinor MajorSeq=2000301, Serl=1000003)이 0건이라 zoneSource:'terminal'
 *   경로(evdm_SPDPOPDailyWorkProcLocAllQuery)에서 누락된다 — 96만 terminal에 걸려 있었다.
 *   그래서 cp-fab을 'location'(EVDM_TPDPOPLocation 직접 조회, 단말 매핑 불필요)으로 바꾸고
 *   이름에 '제관'이 포함된 구역만 채택한다. cp-assy는 기존 'terminal' 그대로 두되(조립 구역은
 *   전부 단말 매핑이 있다) 이름에 '제관'이 포함된 구역(96)만 제외해 cp-fab과 겹치지 않게 한다.
 *   ERP에 97~103의 단말 매핑이 등록되면 cp-fab도 zoneSource:'terminal'로 되돌리고
 *   zoneInclude/zoneExclude를 지우면 된다(그때는 cp-assy도 fe/at처럼 필터 불필요).
 */
export type PopLineKey = 'fe' | 'cp-assy' | 'cp-fab' | 'rd' | 'at';

export const POP_LINE_KEYS: readonly PopLineKey[] = ['fe', 'cp-assy', 'cp-fab', 'rd', 'at'];

export interface PopLineProfile {
  key: PopLineKey;
  factUnit: number;
  depts: readonly number[];
  zoneSource: 'terminal' | 'location';
  /** 지정 시 ProcLocName이 이 패턴에 매치하는 구역만 채택 (결함1) */
  zoneInclude?: RegExp;
  /** 지정 시 ProcLocName이 이 패턴에 매치하는 구역을 제외 (결함1) */
  zoneExclude?: RegExp;
}

export const POP_LINE_PROFILES: Record<PopLineKey, PopLineProfile> = {
  fe: { key: 'fe', factUnit: 3, depts: [20, 949], zoneSource: 'terminal' },
  'cp-assy': {
    key: 'cp-assy',
    factUnit: 2,
    depts: [19],
    zoneSource: 'terminal',
    zoneExclude: /제관/,
  },
  'cp-fab': {
    key: 'cp-fab',
    factUnit: 2,
    depts: [852],
    zoneSource: 'location',
    zoneInclude: /제관/,
  },
  rd: { key: 'rd', factUnit: 6, depts: [176], zoneSource: 'location' },
  at: { key: 'at', factUnit: 4, depts: [941], zoneSource: 'terminal' },
};

/** `line` 쿼리 → 프로파일. 미지정은 null(통합 페이지 경로), 미등재는 예외. */
export function resolvePopLine(line: string | undefined): PopLineProfile | null {
  if (line === undefined) return null;
  if ((POP_LINE_KEYS as readonly string[]).includes(line)) {
    return POP_LINE_PROFILES[line as PopLineKey];
  }
  throw new Error(`unknown line: ${line}`);
}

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

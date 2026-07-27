// frontend/lib/bomHubQueryCodes.mjs
// BOMHub 조회(일반/CP/클램프) 통합화면 — 사업부별 주 그리드 SP 확정 상수.
// 클라이언트/서버 공용 — DB 접근·네트워크 절대 금지 (구조는 bomHubCodes.mjs/bomHubBuyReqCodes.mjs와 동일 원칙).
// 근거: docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md (Phase 0 Discovery, 2026-07-26).
//
// ⚠ 이 파일의 값은 Task 0.5 브리프의 최초 예시값(qryType 정수·evdm_SPDPBOMALLQuery 등)과 다르다 —
// 그 예시는 Phase 0 완료 전에 작성된 추측이었고, 아래는 discovery doc 실측/사용자 확인으로 대체됐다.

export { pickPbomColumns, PO_STATUS, normalizeFlag, PBOM_GRID_COLS, DEFAULT_GRID_KEYS } from './bomHubCodes.mjs';

/** 사업부 셀렉터 3종. bizUnit=0은 아직 사업부 필터값 미확정(빌드 시 화면 필터 실측 대입 예정)을 뜻하는 placeholder. */
export const DIVISIONS = [
  { key: 'general', label: '일반', bizUnit: 0 },
  { key: 'cp', label: 'CP', bizUnit: 0 },
  { key: 'clamp', label: '클램프', bizUnit: 0 },
];

/**
 * 사업부별 주 그리드(PBOM 소요자재 상세) SP 설정 — discovery doc "Phase 0 해소" 최종 전략표.
 * 3개 분할 전부 serviceSeq=2002876 / block='DataBlock2' 봉투(입력 INDAT + 출력 247컬럼)를 공유하며,
 * 분할별로 다른 것은 산출 SP와 그 SP의 실쓰기 유무뿐이다(사용자 확인 §1, 2026-07-26).
 *
 * 필드:
 *   sp         — 지금 당장 웹에서 안전하게 EXEC 가능한 SP명. 아직 없으면 null(= 호출 금지, pending 참조).
 *   strategy   — 'direct'(원본 직접 화이트리스트) | 'web-copy'(실쓰기 제거한 _WEB 복사본 필요) | 'tbd'(주 SP 자체 미확정).
 *   pending    — true면 `sp`가 null이거나 아직 배포되지 않은 상태 — 빌드 태스크에서 게이트 통과 후 채운다.
 *   sourceSp   — 'web-copy'/'tbd'에서 참고용 원본(실쓰기 有) SP명. 'direct'는 sp와 동일하므로 null.
 *   pendingSp  — 'web-copy'에서 배포 예정 `_WEB` 복사본 대상명(아직 미존재). 그 외 null.
 *   inputFields— DataBlock2 INDAT 조인 구동키(CP 0.1 실측: CompanySeq/BizUnit/SpecSeq/SpecSerl/OrderInfoSeq).
 *                일반/클램프도 같은 DataBlock2 봉투를 공유하므로 동일 키셋을 채택(개별 SP 확정 전 임시,
 *                주 SP 재확정 시 실측 대조 필요 — note 참조).
 *   note       — 판정 근거/주의사항 요약. discovery doc 해당 섹션이 정본.
 */
export const DIVISION_SP = {
  general: {
    sp: 'evdm_SPDSummarizedEBOMPBOMQuery_WEB',
    serviceSeq: 2002876,
    block: 'DataBlock2',
    strategy: 'web-copy',
    pending: false,
    sourceSp: 'evdm_SPDSummarizedEBOMPBOMQuery',
    pendingSp: 'evdm_SPDSummarizedEBOMPBOMQuery_WEB',
    inputFields: ['CompanySeq', 'BizUnit', 'SpecSeq', 'SpecSerl', 'OrderInfoSeq'],
    note: '원본(sourceSp)은 clamp와 동일 패턴(evdm_TPDSpecBomOrderBuyReq 실 INSERT/UPDATE 트리거, 런타임 데이터·상태라 '
      + '웹 파라미터로 차단 불가)이라 원본 직접 화이트리스트는 금지. `_WEB` 복사본(pendingSp)은 write 블록 제거 후 '
      + '2026-07-27 운영(ERP-DB-MAIN/evdm) 배포·검증 완료 — read-only 확정(canary A evdm_TPDSpecBomOrderBuyReq delta 0 '
      + 'x13 EXEC, 73컬럼/최대 8,357행 실측, docs/superpowers/specs/_discovery/2026-07-28-general-web-deploy-verify.log). '
      + '⚠ 시맨틱: clamp와 동일 — 웹은 이미 생성된 PBOM만 표시, 조회 시점에 자동 생성하지 않는다(사용자 확인). '
      + 'general은 BizUnit 무관(공유 사양 리스트, DIVISIONS의 bizUnit=0 placeholder) — 사업부는 SP 선택만 바뀌고 '
      + '필터 자체는 CP/클램프와 동일 구조를 공유한다. UI는 web-copy 배너를 그대로 노출한다.',
  },
  cp: {
    sp: 'EVDM_SPDGroupStructure_CP_PBOMQuery',
    serviceSeq: 2002876,
    block: 'DataBlock2',
    strategy: 'direct',
    pending: false,
    sourceSp: null,
    pendingSp: null,
    inputFields: ['CompanySeq', 'BizUnit', 'SpecSeq', 'SpecSerl', 'OrderInfoSeq'],
    note: 'read-only 확정(전이폐포 6종 실테이블 write 0 + 라이브 delta-0 멱등 3회, discovery doc §CP Step1/3). '
      + "SP 본문의 @QryType='S'는 재고조회 모드(실재고)를 나타내는 하드코딩 로컬 변수일 뿐 조회/생성 게이트가 아니다 — "
      + '호출자가 넘기는 파라미터가 아니므로 이 상수 스키마에 정수 필드로 모델링하지 않는다.',
  },
  clamp: {
    sp: 'EVDM_SPDGroupStructureClampPbomQuery_WEB',
    serviceSeq: 2002876,
    block: 'DataBlock2',
    strategy: 'web-copy',
    pending: false,
    sourceSp: 'EVDM_SPDGroupStructureClampPbomQuery',
    pendingSp: 'EVDM_SPDGroupStructureClampPbomQuery_WEB',
    inputFields: ['CompanySeq', 'BizUnit', 'SpecSeq', 'SpecSerl', 'OrderInfoSeq'],
    note: '원본(sourceSp)은 조회 중 evdm_TPDSpecBomOrderBuyReq에 실 INSERT×2/UPDATE(별칭 PBOM)를 일으키며, '
      + '트리거는 @PuCheck/@BomChk 등 런타임 데이터·상태라 웹 파라미터로 차단 불가(discovery doc §클램프 Step1). '
      + '원본 직접 화이트리스트는 여전히 금지. `_WEB` 복사본(pendingSp)은 write 블록 제거 후 2026-07-27 운영(172.18.100.206/evdm) '
      + '배포·검증 완료 — read-only 확정(canary A evdm_TPDSpecBomOrderBuyReq delta 0 x5 EXEC, 73컬럼/266행 실측, '
      + 'docs/superpowers/specs/_discovery/2026-07-27-clamp-web-deploy-verify.log). '
      + '⚠ 시맨틱: 웹은 이미 생성된 PBOM만 표시 — 원본 ERP 화면처럼 조회 시점에 PBOM을 자동 생성하지 않는다(사용자 확인). '
      + 'UI는 이 사실을 배너로 고지한다.',
  },
};

/**
 * 수주실적조회(클램프, 화면 2003686) — BOMHub 조회 통합화면과는 별도 모듈(요약/집계 성격, 다른 서비스).
 * discovery doc §수주실적조회(클램프) Task 0.4: read-only 확정(전이폐포 4종 write 0 + 라이브 delta-0 양DB).
 */
export const ORDER_RESULT_SP = {
  sp: 'EVDM_SPDSpecOrderInfoResult_AT',
  serviceSeq: 2002728,
  block: 'DataBlock3',
  strategy: 'direct',
  pending: false,
  sourceSp: null,
  pendingSp: null,
  inputFields: ['CompanySeq', 'BizUnit', 'SpecSeq', 'FDate'],
  note: '입력은 DataBlock3(BizUnit/SpecSeq/FDate만 실소비, ModelSeq는 봉투에 있으나 미소비). '
    + '출력은 정적 SQL로 채운 동적 크로스탭 #DynamicDataSet(sp_executesql/EXEC(@sql) 동적실행 0건, 육안검사 통과). '
    + '전이폐포 4종(_SACGetAccTerm/_SCOMProgressTracking/_SLGGetInOutStock 포함) 전부 실테이블 write 0.',
};

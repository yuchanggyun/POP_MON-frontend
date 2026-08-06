/**
 * 서비스(AS) 입력화면 공통 CODEHELP lookup — READ-ONLY SP 화이트리스트.
 *
 * 프론트 코드값 입력(콤보/검색팝업)의 데이터 소스. 표준 `_SCACodeHelp*` 코드도움 SP를
 * `WorkingTag='Q'`(조회 전용)로 호출한다. 미등재 SP 호출은 `assertLookupSpWhitelisted`가 차단한다.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DML-0 감사 (운영 본문 실측)
 *   측정: ERP-DB-MAIN / EVDM · 2026-08-04 14:35 · READ-ONLY (core.prod_readonly)
 *   방법: 운영 sys.sql_modules 정의를 UTF-16 디코드 → 주석 제거(블록/라인) →
 *         INSERT/UPDATE/DELETE/MERGE 대상 추출 → `#`(임시)·`@`(테이블변수) 제외.
 *   결과: 배선하는 16종 전부 **실테이블 쓰기 0**. 쓰기는 전부 `#`임시테이블뿐이다.
 *         (Cust `#CustEmp`, Item `#SCACodeHelpItem`, Emp `#Temp_EmpList*`, LotNo `#GetInOutLot*`/`#TempLot`)
 *   중첩 EXEC 재귀 감사: Item→`_SCOMEnv`(환경조회, DML clean), LotNo→`_SLGGetInOutLotStock`(20KB, DML clean).
 *         Combo(U/S)Minor→`_SCACodeHelp(U/S)Minor`는 Param2/Param3 지정 시에만 분기 — 본 모듈은
 *         major(=Param1)만 전달하므로 도달 불가(순수 SELECT 경로만 사용).
 *   상세 근거: docs/superpowers/specs/_discovery/2026-08-04-svc-lookup-audit.md
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * CodeHelpSeq·DefQueryOption·Seq/Name 컬럼은 운영 `_TCACodeHelpData`(CompanySeq=0, 정의 원장)
 * 실측으로 확정. 각 SP 본문의 OPENXML/WHERE·출력 컬럼과 교차확인했다(추측 없음).
 */

/** 코드도움 lookup 항목 계약 */
export interface LookupEntry {
  /** 호출 SP */
  sp: string;
  /** _TCACodeHelpData 원장의 CodeHelpSeq (SP 내부 분기·군 필터 결정) */
  codeHelpSeq: number;
  /** 조회구분 (SP 내부 LIKE 대상 컬럼 결정) */
  defQueryOption: number;
  /** 결과행의 seq(값) 컬럼명 */
  seqCol: string;
  /** 결과행의 name(표시) 컬럼명 */
  nameCol: string;
  /** 부가 노출 컬럼: {응답키: 원본컬럼} */
  extra?: Record<string, string>;
  /** SP가 @UserSeq 를 선언하는가 (로그인정보 경로). 표준 코드도움 시그니처엔 없다 — Item만 true */
  acceptsUserSeq?: boolean;
  /** param1~4 의 의미 (문서화용) */
  paramDoc?: string;
  /**
   * 요청에 param 이 없을 때 적용할 기본 Param — 원화면 컨트롤 메타(CodeHelpParams)가
   * 고정 파라미터를 박아 두는 코드(예: costtype '8907|1')를 서버측에서 재현한다.
   */
  defaultParams?: { param1?: string; param2?: string; param3?: string; param4?: string };
}

/**
 * code → SP 매핑. (task 명세의 13종 + combo/siasclass 내부 사용 3종)
 * DefQueryOption 은 전부 "이름 검색"(=1) 기본. seq/name 컬럼은 SP 출력 실측.
 */
export const LOOKUP_ENTRIES: Readonly<Record<string, LookupEntry>> = Object.freeze({
  cust: {
    sp: '_SCACodeHelpCust',
    codeHelpSeq: 17001, // 거래처(전체)
    defQueryOption: 1, // 거래처명(TrunName) LIKE
    seqCol: 'CustSeq',
    nameCol: 'CustName',
    extra: { custNo: 'CustNo', bizNo: 'BizNo' },
    paramDoc: 'Param1=거래처그룹코드, Param2=기준일',
  },
  item: {
    sp: '_SCACodeHelpItem',
    codeHelpSeq: 18001, // 품명(전체·상태무시)
    defQueryOption: 1, // 품명(ItemName) LIKE
    seqCol: 'ItemSeq',
    nameCol: 'ItemName',
    extra: { itemNo: 'ItemNo', spec: 'Spec', unitName: 'UnitName', unitSeq: 'UnitSeq' },
    acceptsUserSeq: true, // Item SP만 @UserSeq/@BizUnit 등 로그인정보 파라미터 선언
    paramDoc: 'Param1=품목분류(2001~), Param2=제/자재구분, Param3=자산, Param4=1이면 사업부문품목필터 해제',
  },
  emp: {
    sp: '_SCACodeHelpEmp',
    codeHelpSeq: 10009, // 사원
    defQueryOption: 1,
    seqCol: 'EmpSeq',
    nameCol: 'EmpName',
    extra: { empId: 'EmpID', deptName: 'DeptName', deptSeq: 'DeptSeq' },
    paramDoc: 'Param1=사원구분(ValueSeq)',
  },
  dept: {
    sp: '_SCACodeHelpDept',
    codeHelpSeq: 10010, // 부서
    defQueryOption: 1, // DeptName LIKE (DefQ=0이면 DeptSeq)
    seqCol: 'BeDeptSeq',
    nameCol: 'BeDeptName',
    extra: { abrName: 'AbrDeptName', isUse: 'IsUse' },
    paramDoc: 'Param1=영업사업부문(BizUnit), Param2=생산사업장(FactUnit)',
  },
  project: {
    sp: '_SCACodeHelpProject',
    codeHelpSeq: 70001, // 프로젝트
    defQueryOption: 1, // PJTName LIKE
    seqCol: 'PJTSeq',
    nameCol: 'PJTName',
    extra: { pjtNo: 'PJTNo' },
    paramDoc: 'Param1=BizUnit, Param2=PJTType, Param3=PJT구분, Param4=완료/중단필터(""=제외)',
  },
  tool: {
    sp: '_SCACodeHelpTool',
    codeHelpSeq: 60003, // 설비
    defQueryOption: 1, // ToolName LIKE @Keyword+'%'
    seqCol: 'ToolSeq',
    nameCol: 'ToolName',
    extra: { toolNo: 'ToolNo', spec: 'Spec' },
    paramDoc: 'Param1=WorkCenterSeq, Param2=AssyItemSeq, Param3=금형여부, Param4=CustSeq',
  },
  model: {
    sp: '_SCACodeHelpModel',
    codeHelpSeq: 80003, // 모델명
    defQueryOption: 1, // ModelName LIKE
    seqCol: 'ModelSeq',
    nameCol: 'ModelName',
    extra: { modelNo: 'ModelNo', spec: 'ModelSpec' },
    paramDoc: 'Param1=SMModelKind',
  },
  lot: {
    sp: '_SCACodeHelpLotNo',
    codeHelpSeq: 18086, // LotNo
    defQueryOption: 1,
    seqCol: 'LotSeq',
    nameCol: 'LotNo',
    extra: { itemName: 'ItemName', stockQty: 'StockQty', whSeq: 'WHSeq' },
    // ⚠ #GetInOutLot 적재가 `AND ItemSeq=@Param1` 무조건 조건 — Param1(ItemSeq) 미지정 시 0행.
    paramDoc: 'Param1=ItemSeq(필수), Param2=WHSeq, Param3=기준일(YYYYMMDD)',
  },
  curr: {
    sp: '_SCACodeHelpCurr',
    codeHelpSeq: 10005, // 통화
    defQueryOption: 1, // CurrName LIKE @Keyword+'%'
    seqCol: 'CurrSeq',
    nameCol: 'CurrName',
    paramDoc: "Param1=자국통화포함(''/'1'=포함, '0'=제외)",
  },
  unit: {
    sp: '_SCACodeHelpUnit',
    codeHelpSeq: 10007, // 단위
    defQueryOption: 1,
    // ⚠ 출력컬럼이 Value/MinorName (다른 SP와 다름)
    seqCol: 'Value',
    nameCol: 'MinorName',
    paramDoc: 'Param1=ItemSeq, Param2=NameCodeHelp군',
  },
  wh: {
    sp: '_SCACodeHelpWH',
    codeHelpSeq: 10006, // 창고
    defQueryOption: 1, // DefQ=1이면 WHName LIKE (DefQ=0이면 WHSeq)
    seqCol: 'WHSeq',
    nameCol: 'WHName',
    extra: { factUnitName: 'FactUnitName', bizUnitName: 'BizUnitName' },
    paramDoc: 'Param1=BizUnit, Param2=FactUnit, Param3=창고구분(,구분), Param4=관리사원',
  },
  cctr: {
    sp: '_SCACodeHelpCCtr',
    codeHelpSeq: 50001, // 활동센터
    defQueryOption: 1, // CCtrName LIKE
    seqCol: 'CCtrSeq',
    nameCol: 'CCtrName',
    paramDoc: 'Param1=활동분류, Param2=제조/판관/PJT, Param3=원가단위',
  },
  dvplace: {
    sp: '_SCACodeHelpDVPlace',
    codeHelpSeq: 80018, // 거래처납품처
    defQueryOption: 1, // 납품거래처명 LIKE
    seqCol: 'DVPlaceSeq',
    nameCol: 'DVPlaceName',
    extra: { custName: 'CustName', custSeq: 'CustSeq' },
    paramDoc: 'Param1=CustSeq',
  },
  /**
   * 사업부문 — `_TDABizUnit`은 minor 코드가 아니라 Combo(U/S)Minor 로 못 다룬다(R1 concern).
   * DML-0 감사: 운영 본문 실측 — 순수 SELECT(_TDABizUnit ⋈ _TDAAccUnit, IsUse='1'), 쓰기 0,
   * 중첩 EXEC 없음. 측정: ERP-DB-MAIN / EVDM · 2026-08-05 13:44 · READ-ONLY (core.prod_readonly).
   * ⚠ @CodeHelpSeq 는 SP 본문에서 미사용(분기 없음) — 0 전달. Keyword 는 `LIKE LTRIM(RTRIM(@Keyword))`
   * 원문 그대로라 서비스 buildKeyword('%kw%'/'%') 규칙과 정합.
   */
  bizunit: {
    sp: '_SCACodeHelpBizUnit',
    codeHelpSeq: 0, // SP 본문 미사용(실측)
    defQueryOption: 1, // 1=BizUnitName LIKE (0=BizUnit 코드)
    seqCol: 'BizUnit',
    nameCol: 'BizUnitName',
    extra: { accUnit: 'AccUnit', accUnitName: 'AccUnitName' },
    paramDoc: "Param1=회계단위(AccUnit) 필터(''=전체)",
  },
  /**
   * 작업명(AS서비스) — 서비스처리(2000042) 작업시간 그리드 c13/14 실측(CodeHelpConst=89008).
   * SP 는 기존 감사 완료된 `_SCACodeHelpItem`(위 item 항목과 동일 본문) — CodeHelpSeq 89008
   * 이 SP 내부 군 분기(AS서비스 품목군)를 결정한다. 신규 SP 감사 불필요(동일 SP 재사용).
   */
  workitem: {
    sp: '_SCACodeHelpItem',
    codeHelpSeq: 89008, // AS서비스 (_TCACodeHelpData 실측 2026-08-06)
    defQueryOption: 1,
    seqCol: 'ItemSeq',
    nameCol: 'ItemName',
    extra: { itemNo: 'ItemNo', spec: 'Spec' },
    acceptsUserSeq: true,
  },
  /**
   * AS비용구분 — 서비스처리(2000042) 투입자재 그리드 c14 실측(CodeHelpConst=2000006,
   * CodeHelpParams='8907|1'). DML-0 감사: 운영 본문 실측 — 순수 SELECT(_TDAUMinor ⋈
   * _TDAUMinorValue, MajorSeq=@Param1 AND ValueText=@Param2), 쓰기 0, 중첩 EXEC 없음.
   * 측정: ERP-DB-MAIN / EVDM · 2026-08-06 10:06 · READ-ONLY (core.prod_readonly).
   * 단순 U8907 콤보가 아니라 추가항목 ValueText='1'(AS용 플래그) 필터가 걸린 부분집합이다.
   */
  costtype: {
    sp: 'EVDM_SCACodeHelpCostType',
    codeHelpSeq: 2000006, // 참고용(SP 본문 미사용)
    defQueryOption: 1,
    seqCol: 'CostType',
    nameCol: 'CostTypeName',
    defaultParams: { param1: '8907', param2: '1' }, // 원화면 CodeHelpParams '8907|1' 재현
    paramDoc:
      "Param1=MajorSeq(8907), Param2=추가항목 ValueText 필터(투입자재 '1'/부대비 SS3·SS6 '0' — 시트 실측)",
  },
  /**
   * 원인처(품질관리 SS7 c3, CodeHelpConst=2000016 실측) — EVDM 거래처 코드도움 변형.
   * DML-0 감사: 정적 쓰기 0 + 동적 SQL(sp_executesql) 문자열 리터럴 내 쓰기 키워드 0건
   * (SELECT 전용 검색 조립). 측정: ERP-DB-MAIN / EVDM · 2026-08-06 10:14 · READ-ONLY.
   */
  qccust: {
    sp: 'EVDM_SCACodeHelpCust',
    codeHelpSeq: 2000016, // 거래처_EVDM (_TCACodeHelpData 실측)
    defQueryOption: 1, // CustName LIKE
    seqCol: 'CustSeq',
    nameCol: 'CustName',
    paramDoc: 'Param1=거래처그룹코드, Param2=기준일',
  },
});

/** 고정콤보 (기타코드) — table U|S → SP. major(=MajorSeq) 는 Param1 로 전달. */
export const COMBO_SP: Readonly<Record<'U' | 'S', string>> = Object.freeze({
  U: '_SCACodeHelpComboUMinor', // 사용자정의 기타코드 (_TDAUMinor)
  S: '_SCACodeHelpComboSMinor', // 시스템제공 기타코드 (_TDASMinor)
});
/** Combo 출력: MinorName / Value */
export const COMBO_SEQ_COL = 'Value';
export const COMBO_NAME_COL = 'MinorName';

/**
 * AS 분류 종속 (대/중/소). 실측(운영 _TDAUMajor):
 *   10010 AS대분류 · 10011 AS중분류 · 10012 AS소분류.
 * 대분류(level 1)는 _SCACodeHelpSIASClass 에 분기가 없어 ComboUMinor(major=10010)로 조회한다.
 * 중/소분류는 SIASClass 89017/89018 — 상위분류 seq를 @Param1 로 받는다(SP 본문 `AND (@Param1='' OR B.ValueSeq=@Param1)`).
 */
export const SIAS_CLASS_LEVELS = Object.freeze({
  1: { via: 'combo' as const, comboMajor: 10010, seqCol: COMBO_SEQ_COL, nameCol: COMBO_NAME_COL },
  2: {
    via: 'sias' as const,
    sp: '_SCACodeHelpSIASClass',
    codeHelpSeq: 89017,
    seqCol: 'ASMClass',
    nameCol: 'ASMClassName',
  },
  3: {
    via: 'sias' as const,
    sp: '_SCACodeHelpSIASClass',
    codeHelpSeq: 89018,
    seqCol: 'ASLClass',
    nameCol: 'ASLClassName',
  },
});

/** 호출 허용 SP 전체 집합 (미등재 호출 차단 게이트) */
export const LOOKUP_SP_WHITELIST: ReadonlySet<string> = new Set<string>([
  ...Object.values(LOOKUP_ENTRIES).map((e) => e.sp),
  ...Object.values(COMBO_SP),
  '_SCACodeHelpSIASClass',
]);

export function assertLookupSpWhitelisted(sp: string): void {
  if (!LOOKUP_SP_WHITELIST.has(sp)) {
    throw new Error(`SP not whitelisted (svc-lookup read-only gate): ${sp}`);
  }
}

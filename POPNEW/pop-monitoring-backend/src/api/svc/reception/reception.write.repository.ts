import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { runInTx, execSp as realExecSp } from '../_shared/write-tx';
import { buildRootXml, parseCheckOut } from '../_shared/write-xml';

const PGM_SEQ = 2000040;

/**
 * 실측(db206, EVDMCommon 메타 3종 교차확인 — Task C1 STEP0):
 * ① `_TCAServiceMethodScript`: evdm_SSIASCustRecvCheck(SqlScriptSeq=2000102, MethodSeq=2),
 *    evdm_SSIASCustRecvSave(SqlScriptSeq=2000103, MethodSeq=3) 모두 ServiceSeq=2000060에 결선.
 * ② K-WF 체인(`_TCAServiceMethodKWF WHERE ServiceSeq=2000059 AND MethodSeq=2`, 화면
 *    PgmMethodItem의 "저장" 버튼이 실제로 부르는 오케스트레이터): OrderSeq=1→ProcessServiceSeq=2000060/
 *    ProcessMethodSeq=2(Check), OrderSeq=2→.../ProcessMethodSeq=3(Save) — 둘 다 ProcessServiceSeq=2000060로
 *    호출됨(①과 교차일치). 즉 Check/Save 모두 @ServiceSeq=2000060.
 * ③ **`evdm_SSIASCustRecvItemSave`(3번째 SP)는 이 오케스트레이터에서 절대 실행되지 않는다** —
 *    OrderSeq=3(ProcessServiceSeq=2000060/ProcessMethodSeq=5)이 KWF 정의에 존재하지만 `NotUse=1`이며,
 *    런타임 캐시 생성 SP `_SCAServiceMethodKWFMakeCache`(EVDMCommon, 소스 실측)가
 *    `WHERE ... AND NotUse <> 1`로 캐시(`_TCAServiceMethodKWFCache`, 실제 실행 시 조회되는 테이블)를
 *    구성할 때 이 단계를 명시적으로 제외한다 — 즉 화면의 "저장" 버튼은 물리적으로 Check→Save
 *    2단만 실행하며 ItemSave는 절대 호출되지 않는다(`_TCAPgmMethodItem`에도 PgmSeq=2000040 +
 *    ServiceSeq=2000060 + MethodSeq=5 직결 바인딩이 없음 — 다른 경로로도 호출 안 됨, 확인됨).
 *    덧붙여 `evdm_SSIASCustRecvItemSave`는 소스상 `'DataBlock2'`를 하드코딩해 호출하는데,
 *    `_TCAServiceDataBlockSQL`에는 ServiceSeq=2000060용 DataBlock2 자체가 등록돼 있지 않다
 *    (DataBlock1/3/4/5만 존재) — 설령 호출하더라도 B1이 경고한 그 함정(`@@ROWCOUNT=0` 즉시
 *    RETURN, 에러 없이 조용히 아무 것도 안 함)에 그대로 걸린다. 이 두 가지 독립 증거(①KWF
 *    NotUse=1 배제, ②DataBlock2 미등록)로 볼 때 3단 체인은 **브리프 초안(discovery 0727)의
 *    오기이며, 실제 운영 체인은 Check→Save 2단**이다(2026-07-28 재검증 확정 — 원 discovery는
 *    SqlScriptSeq 결선만 확인하고 NotUse 플래그를 못 봤음). Save SP 소스(177~231행) 자체에
 *    `_TSIASCustRecv` + `EVDM_TSIASCustRecv` 두 테이블 INSERT가 모두 WorkingTag='A' 분기 안에
 *    들어 있어(같은 DataBlock1 값으로), ItemSave 없이도 데이터 손실이 없음을 재확인.
 *
 * ⚠ 추가 발견(STEP3 TRAN-ROLLBACK 실검증 중, 브리프에 없던 새 함정): `_TSIASCustRecv`에는
 * AFTER INSERT,UPDATE 트리거 `evdm_Tr_TSIASCustRecv`가 걸려 있다. 매 신규 INSERT마다 자동으로
 * (a) `evdm_TSIASAssure`(판매보증기간 — Task B1 warranty-period가 다루는 그 테이블)에 보증행을
 * 1건 생성(InOutType='2000115004', SourceKeySeq=RecvSeq, LotNo/SerialNo/Remark를 방금 넣은 값
 * 그대로 복사)하고 (b) `RecvNo`와 일치하는 프로젝트가 `_tpjtproject`에 없으면 신규 프로젝트
 * 1건을 자동 생성해 `_TSIASCustRecv.PJTSeq`를 되돌려 갱신한다. 즉 이 write()는 겉보기엔
 * 서비스접수 1건 INSERT지만 실제로는 항상 보증기간행 1건 + (조건부) 프로젝트 1건까지 함께
 * 생성하는 3-테이블 연쇄 쓰기다. `evdm_TSIASAssure.LotNo`가 NOT NULL이라 `lotNo`를 필수로
 * 승격했다(REQUIRED_KEYS 참조) — 비우면 트리거 INSERT가 실패해 트랜잭션 전체가 죽는다(실측
 * 확인: "Cannot insert the value NULL into column 'LotNo', table 'EVDM.dbo.evdm_TSIASAssure'").
 *
 * ★ R3(호기/사양) 확정 — 2026-08-05 db206 READ-ONLY 재실측(위 07-28 결론을 필드 단위로 확증):
 *   Save SP `evdm_SSIASCustRecvSave` 의 EVDM_TSIASCustRecv INSERT(WorkingTag='A')·UPDATE
 *   (WorkingTag='U') 두 분기가 **DataBlock1 에서 직접** SuffName/Hogi/WorkOilCapa1/WorkOilCapa2/
 *   WorkPress/AccGasPress/BHCasPress1/BHCasPress2/ReliefPress/UseTime/ZipCD 를 쓴다. 그리고
 *   `_TCAServiceDataBlockSQL(CompanySeq=0,ServiceSeq=2000060,DataBlock1)` SchemaSQL 에 이 11개
 *   컬럼이 전부 선언돼 있다(그래서 Save SP 가 컴파일/실행됨). 즉 **호기/사양은 DataBlock1 로 저장되며
 *   3번째 ItemSave EXEC 는 불필요**하다. 오히려 `evdm_SSIASCustRecvItemSave` 는 DataBlock2 를 읽는데
 *   Hogi 스키마가 등록된 ServiceSeq 는 2000245/246/266/267/270/585 뿐 **2000060 엔 DataBlock2 미등록**
 *   → @ServiceSeq=2000060 으로 호출하면 temp 에 Status 컬럼이 없어 `Invalid column name 'Status'` 로
 *   체인이 깨질 위험까지 있다(무해한 no-op 이 아님). 설계 §1.4 의 "ItemSave 3단" 표기는 저장'대상'을
 *   가리킨 것이지 실행 스텝이 아니며, 실제 재현은 이 파일이 DataBlock1 을 확장하는 방식이다.
 *   ⚠ SuffSeq2: DataBlock1 스키마엔 있으나 EVDM_TSIASCustRecv·_TSIASCustRecv 어디에도 저장 컬럼이
 *   없어(실측) 재현 대상에서 제외 — 저장되는 값은 SuffName(표시명)뿐(concern).
 */
const SERVICE_SEQ = 2000060;
const COMPANY_SEQ = 1;
/** 실측: DataBlock1 SchemaSql이 element-centric OPENXML(WITH #tbl) — xmlFlags=2(XML_ELEMENT). */
const XML_FLAGS = 2;

/** 신규 접수(WorkingTag='A') 최소 필수 입력 — _TSIASCustRecv NOT NULL 컬럼(sys.columns 실측) 중
 * Save SP의 INSERT SELECT가 ISNULL로 감싸지 않은 것만(PJTseq/Remark는 SP가 ISNULL(...,0/'')로
 * 감싸 옵션 처리하므로 제외) + `lotNo`(아래 참조 — _TSIASCustRecv 자체는 nullable이지만 트리거가
 * 요구하는 전이 필수 필드). 누락 시 SQL이 NOT NULL 제약으로 에러를 내기 전에 400으로 먼저 차단한다.
 *
 * ⚠ STEP0 db206 TRAN-ROLLBACK 실검증(STEP3) 중 발견(브리프에 없던 새 함정): `_TSIASCustRecv`에는
 * AFTER INSERT,UPDATE 트리거 `evdm_Tr_TSIASCustRecv`가 걸려 있고, 신규 INSERT마다 자동으로
 * ① `evdm_TSIASAssure`(판매보증기간, B1 warranty-period가 다루는 그 테이블)에 보증행 1건을
 * `LotNo`(NOT NULL) 포함해 생성하고 ② 매칭 프로젝트가 없으면 `_tpjtproject`에 신규 프로젝트
 * 1건을 만들어 `_TSIASCustRecv.PJTSeq`를 되돌려 갱신한다. `lotNo`를 비워 보내면(원 테이블은
 * nullable이라 Save 자체는 통과) 트리거의 `evdm_TSIASAssure` INSERT가 NOT NULL 위반으로 실패해
 * 트랜잭션 전체가 죽는다(실측: `Cannot insert the value NULL into column 'LotNo', table
 * 'EVDM.dbo.evdm_TSIASAssure'`). 그래서 `lotNo`는 이 리포지토리 계약상 필수로 승격한다. */
const REQUIRED_KEYS = [
  'custSeq',
  'ashClass',
  'asmClass',
  'aslClass',
  'recvDate',
  'recvTime',
  'recvDeptSeq',
  'recvEmpSeq',
  'reqDate',
  'reqTime',
  'reqName',
  'reqCall',
  'deptSeq',
  'empSeq',
  'chargeType',
  'itemSeq',
  'serialNo',
  'asState',
  'bizUnit',
  'lotNo',
] as const;

/**
 * 문자 필드 상한 (max_chars, 운영 sys.columns 실측 — 측정: ERP-DB-MAIN / EVDM ·
 * 2026-08-05 13:41 · READ-ONLY). ⚠ OPENXML 은 초과분을 **예외 없이 잘라 저장**하므로
 * (db-safety.md nvarchar 함정) DB 도달 전에 400 으로 차단한다.
 * nvarchar(max) 필드(remark/asState/asCheck/신품교체 메모 4종)는 상한 없음 — 미등재.
 */
const MAX_CHARS: Readonly<Record<string, number>> = Object.freeze({
  reqName: 100,
  reqCall: 100,
  serialNo: 20,
  lotNo: 30,
  recvName: 100,
  suffName: 10,
  hogi: 50,
  useTime: 4,
  zipCD: 8,
  buyerSellDate: 8,
  failDate: 8,
  claimedDate: 8,
});

export interface ReceptionWriteInput {
  // 필수(REQUIRED_KEYS와 1:1 대응)
  custSeq: number;
  ashClass: number;
  asmClass: number;
  aslClass: number;
  recvDate: string;
  recvTime: string;
  recvDeptSeq: number;
  recvEmpSeq: number;
  reqDate: string;
  reqTime: string;
  reqName: string;
  reqCall: string;
  deptSeq: number;
  empSeq: number;
  chargeType: number;
  itemSeq: number;
  serialNo: string;
  asState: string;
  bizUnit: number;
  /** _TSIASCustRecv 자체는 nullable이지만 evdm_Tr_TSIASCustRecv 트리거가 evdm_TSIASAssure(LotNo
   * NOT NULL)에 그대로 복사해 넣으므로 사실상 필수(REQUIRED_KEYS 참조). */
  lotNo: string;
  // 선택(nullable 컬럼 — 미지정 시 XML에서 생략, SP가 NULL/기본값 처리)
  pjtSeq?: number;
  remark?: string;
  recvName?: string;
  delvConditionCd?: number;
  finishExpDate?: string;
  smExpKind?: number;
  toolSeq?: number;
  dvPlaceSeq?: number;
  address?: string;
  // ── 추가정보(호기/사양) — R3. 모두 nullable(EVDM_TSIASCustRecv sys.columns 실측). ──
  // ⚠ 저장경로: 별도 ItemSave(DataBlock2)가 아니라 **마스터 Save가 DataBlock1에서 직접**
  //   EVDM_TSIASCustRecv 에 INSERT/UPDATE 한다(evdm_SSIASCustRecvSave 본문 A/U 분기 실측,
  //   2026-08-05 db206 READ-ONLY). 그래서 아래 필드는 DataBlock1 row 에 실린다. 상세는 클래스 주석.
  /** SuffName nvarchar(20)→max 10chars. 부모장비기종 '표시명'. SuffSeq2 는 어느 테이블에도
   *  저장되지 않으므로(EVDM_TSIASCustRecv·_TSIASCustRecv 모두 SuffSeq2 컬럼 없음, 실측) 미포함. */
  suffName?: string;
  /** Hogi nvarchar(100)→max 50chars(운영 .206은 이미 50자, 개발71 Phase0에서 확장 동기화됨). */
  hogi?: string;
  /** 이하 7종 decimal(19,5). */
  workOilCapa1?: number; // 작동유량
  workOilCapa2?: number; // 작동압력1
  workPress?: number; // 작동압력2
  accGasPress?: number; // ACC가스압력
  bhCasPress1?: number; // BH가스압력1
  bhCasPress2?: number; // BH가스압력2
  reliefPress?: number; // 릴리프압력
  /** UseTime nchar(8)→max 4chars. */
  useTime?: string;
  /** ZipCD nchar(16)→max 8chars. */
  zipCD?: string;
  // ── 마스터 확장 — R5. 운영 Save SP INSERT 컬럼 실측(2026-08-05 db206 READ-ONLY)으로
  //   DataBlock1→EVDM_TSIASCustRecv 저장이 확인된 필드만 추가. 전부 nullable.
  //   (InvoiceDate/AssureDateFr·To/ProcSeq 는 Save SP INSERT 목록에 없어 미저장 → 계약 미포함.)
  /** ASCheck nvarchar(max) — 점검내용 메모(R2). */
  asCheck?: string;
  /** 신품교체 메모 4종 — 전부 nvarchar(max). */
  researchComment?: string;
  qcComment?: string;
  branchComment?: string;
  confComment?: string;
  /** 작업점 int (UMinor 2000025). */
  workProcAreaCd?: number;
  /** 접수형태 int (UMinor 2000023). */
  asProcCd?: number;
  /** 보증형태 int (UMinor 2000098). */
  umGuarantType?: number;
  /** BuyerSellDate nchar(8) — YYYYMMDD. */
  buyerSellDate?: string;
  /** FailDate nchar(8) — YYYYMMDD(고장일). */
  failDate?: string;
  /** ClaimedDate nchar(8) — YYYYMMDD(클레임일). */
  claimedDate?: string;
  /** Buyer 거래처 int. */
  buyerCustSeq?: number;
  /** 원천 문서 연결 3종 — 전부 int (EVDM_TSIASCustRecv 실측). */
  inOutType?: number;
  sourceKeySeq?: number;
  sourceKeySerl?: number;
  /** 세션 사용자(감사 귀속) — E2 개방 전 수정 FIX2. 미지정 시 0(기존 동작과 동일, 안전 기본값). */
  userSeq?: number;
  /**
   * 작업 구분 — U/D 확장(2026-08-23 정밀 재감사로 체인 확정):
   * - 'A'(기본): 신규. Check 가 공식 채번.
   * - 'U': 수정 — recvSeq/recvNo 필수. Save U 분기(_TSIASCustRecv UPDATE + EVDM UPDATE/INSERT
   *   폴백). 트리거(AFTER INSERT,UPDATE)는 `not exists(보증행)` 가드가 있어(원문 실측 —
   *   초기 감사에서 누락했던 조건) 수정 시 보증행이 중복 생성되지 않는다(운영 중복그룹 0건 정합).
   * - 'D': 삭제 — recvSeq 필수. Check D 검증(연결 처리(_TSIASCustProc)·정비지시
   *   (EVDM_TSIASCustWorkOder) 존재 시 _SCOMMessage 차단 → Result 로 400). Save D 분기가
   *   원장+EVDM 확장을 별칭 DELETE(초기 감사의 "D 분기 없음"은 별칭 미역추적 오판 — 정정).
   *   보증행·업무일지는 원화면도 지우지 않으므로(트리거 AFTER DELETE 없음·Save D 에 미포함)
   *   잔존이 원화면 재현이다.
   */
  workingTag?: 'A' | 'U' | 'D';
  /** U/D 대상 키. U 는 recvNo 도 필수(Save U 분기가 XML 값으로 갱신). */
  recvSeq?: number;
  recvNo?: string;
}

@Injectable()
export class ReceptionWriteRepository {
  constructor(
    private readonly mssql: MssqlService,
    @Optional() private readonly deps: { execSp?: typeof realExecSp; _mkTx?: any } = {},
  ) {}

  async write(
    input: ReceptionWriteInput,
    opts: { rollbackOnly?: boolean } = {},
  ): Promise<{ recvSeq: number; recvNo: string }> {
    const tag = input.workingTag ?? 'A';
    // U/D 는 대상 키 필수. ⚠D 에서 RecvSeq=0 이면 Check 가 WorkingTag 를 'A' 로 강제 전환해
    // (원문 실측: `IF (SELECT RecvSeq...)=0 UPDATE #temp SET WorkingTag='A'`) 삭제 요청이
    // 신규 채번-INSERT 로 뒤바뀐다 — 반드시 여기서 차단한다.
    if (tag !== 'A') {
      if (!Number.isInteger(input.recvSeq) || (input.recvSeq as number) <= 0) {
        throw new BadRequestException(`${tag === 'U' ? '수정' : '삭제'}에는 recvSeq(양수)가 필수입니다`);
      }
      if (tag === 'U' && (input.recvNo == null || String(input.recvNo).trim() === '')) {
        throw new BadRequestException('수정에는 recvNo 가 필수입니다(Save U 분기가 XML 값으로 갱신)');
      }
    }
    if (tag !== 'D') {
      const missing = REQUIRED_KEYS.filter(
        (k) => (input as unknown as Record<string, unknown>)[k] === undefined,
      );
      if (missing.length > 0) {
        throw new BadRequestException(
          `${tag === 'A' ? '신규' : '수정'}접수 필수 필드 누락: ${missing.join(',')}`,
        );
      }
    }
    // 문자 상한 검증 — OPENXML 무예외 절단(silent truncation) 사전 차단.
    const overflow = Object.entries(MAX_CHARS)
      .filter(([k, max]) => {
        const v = (input as unknown as Record<string, unknown>)[k];
        return typeof v === 'string' && v.length > max;
      })
      .map(([k, max]) => `${k}(≤${max}자)`);
    if (overflow.length > 0) {
      throw new BadRequestException(`입력 길이 초과: ${overflow.join(', ')}`);
    }

    const execSp = this.deps.execSp ?? realExecSp;
    return runInTx(
      this.mssql,
      async (tx) => {
        const mkStdIn = (xml: string) => [
          { name: 'xmlDocument', type: sql.NVarChar(sql.MAX), value: xml },
          { name: 'xmlFlags', type: sql.Int(), value: XML_FLAGS },
          { name: 'ServiceSeq', type: sql.Int(), value: SERVICE_SEQ },
          { name: 'WorkingTag', type: sql.NVarChar(20), value: tag },
          { name: 'CompanySeq', type: sql.Int(), value: COMPANY_SEQ },
          { name: 'LanguageSeq', type: sql.Int(), value: 1 },
          { name: 'UserSeq', type: sql.Int(), value: input.userSeq ?? 0 },
          { name: 'PgmSeq', type: sql.Int(), value: PGM_SEQ },
        ];
        const assertPass = (result: { recordsets: unknown[][] }, label: string) => {
          const out = parseCheckOut(result, ['Result']);
          const msg = out.Result != null ? String(out.Result).trim() : '';
          if (msg !== '') {
            throw new BadRequestException(`서비스접수 ${label} 실패: ${msg}`);
          }
        };

        // ── 삭제(D): 키 봉투만 — Check(연결 처리·정비지시 차단 검증) → Save(D 분기 DELETE) ──
        if (tag === 'D') {
          const delRow = { WorkingTag: 'D', Status: 0, RecvSeq: input.recvSeq };
          const delXml = buildRootXml({ DataBlock1: [delRow] });
          assertPass(await execSp(tx, 'evdm_SSIASCustRecvCheck', mkStdIn(delXml)), '삭제 검증');
          await execSp(tx, 'evdm_SSIASCustRecvSave', mkStdIn(delXml));
          return { recvSeq: input.recvSeq as number, recvNo: input.recvNo ?? '' };
        }

        // 실측(db206, Check SP 143~161행): RecvSeq/RecvNo 채번 UPDATE가 전부
        // `WHERE WorkingTag='A' AND Status=0` 게이트 뒤에 있다 — XML에 <Status>를
        // 안 실으면(OPENXML 미매핑 컬럼은 NULL) 채번은 내부적으로 진행되지만(카운터 소모)
        // 임시테이블 행엔 반영되지 않아 SELECT * 결과의 RecvSeq/RecvNo가 NULL로 나온다
        // (B1 Status 게이트 함정과 동일 패턴). 반드시 Status=0 명시.
        const row: Record<string, unknown> = {
          WorkingTag: tag,
          Status: 0,
          CustSeq: input.custSeq,
          ASHClass: input.ashClass,
          ASMClass: input.asmClass,
          ASLClass: input.aslClass,
          RecvDate: input.recvDate,
          RecvTime: input.recvTime,
          RecvDeptSeq: input.recvDeptSeq,
          RecvEmpSeq: input.recvEmpSeq,
          ReqDate: input.reqDate,
          ReqTime: input.reqTime,
          ReqName: input.reqName,
          ReqCall: input.reqCall,
          DeptSeq: input.deptSeq,
          EmpSeq: input.empSeq,
          ChargeType: input.chargeType,
          ItemSeq: input.itemSeq,
          SerialNo: input.serialNo,
          ASState: input.asState,
          BizUnit: input.bizUnit,
          LotNo: input.lotNo,
        };
        // ── 낙관 필드 — ★게이트 개방 전 검토(2026-08-23, 운영 최근 200건 NULL율 전수 실측)로
        //    "미전송(→NULL)"에서 "항상 전송(기본 0/'')"으로 전환. 원화면은 모든 바인딩 필드를
        //    빈 값이어도 0/''로 채워 저장한다(NULL 0건 — nchar 는 '' 전송 시 자동 공백패딩).
        //    NULL 을 남기면 하류 조회/집계와 데이터 표현이 달라져 "데이터 흐름 동일" 원칙 위반.
        //    예외(원화면도 NULL 200/200 실측): ZipCD·BuyerSellDate — 입력 시에만 전송. ──
        row.PJTSeq = input.pjtSeq ?? 0;
        row.Remark = input.remark ?? '';
        row.RecvName = input.recvName ?? '';
        row.DelvConditionCd = input.delvConditionCd ?? 0;
        row.FinishExpDate = input.finishExpDate ?? '';
        row.SMExpKind = input.smExpKind ?? 0;
        row.ToolSeq = input.toolSeq ?? 0;
        row.DVPlaceSeq = input.dvPlaceSeq ?? 0;
        row.Address = input.address ?? '';
        // 추가정보(호기/사양) — R3. 압력류도 원화면은 0 저장(실측).
        row.SuffName = input.suffName ?? '';
        row.Hogi = input.hogi ?? '';
        row.WorkOilCapa1 = input.workOilCapa1 ?? 0;
        row.WorkOilCapa2 = input.workOilCapa2 ?? 0;
        row.WorkPress = input.workPress ?? 0;
        row.AccGasPress = input.accGasPress ?? 0;
        row.BHCasPress1 = input.bhCasPress1 ?? 0;
        row.BHCasPress2 = input.bhCasPress2 ?? 0;
        row.ReliefPress = input.reliefPress ?? 0;
        row.UseTime = input.useTime ?? '';
        if (input.zipCD !== undefined) row.ZipCD = input.zipCD; // 원화면도 NULL — 예외 유지
        // 마스터 확장 — R5. Save SP 가 DataBlock1 에서 EVDM_TSIASCustRecv 로 직접 저장(실측).
        row.ASCheck = input.asCheck ?? '';
        row.ResearchComment = input.researchComment ?? '';
        row.QCComment = input.qcComment ?? '';
        row.BranchComment = input.branchComment ?? '';
        row.ConfComment = input.confComment ?? '';
        row.WorkProcAreaCd = input.workProcAreaCd ?? 0;
        row.ASProcCd = input.asProcCd ?? 0;
        row.UMGuarantType = input.umGuarantType ?? 0;
        if (input.buyerSellDate !== undefined) row.BuyerSellDate = input.buyerSellDate; // 원화면도 NULL — 예외 유지
        row.FailDate = input.failDate ?? '';
        row.ClaimedDate = input.claimedDate ?? '';
        row.BuyerCustSeq = input.buyerCustSeq ?? 0;
        row.InOutType = input.inOutType ?? 0;
        row.SourceKeySeq = input.sourceKeySeq ?? 0;
        row.SourceKeySerl = input.sourceKeySerl ?? 0;
        // 입력 UI 없는 바인딩 필드 4종 — 원화면 항상 채움(실측) → 상수 직렬화
        row.WorkArea = '';
        row.BSSeq = 0;
        row.OrderSeq = 0;
        row.FileSeq = 0;
        // 수정(U): 대상 키를 Check XML 부터 싣는다(채번 구간은 WorkingTag='A' 전용이라 미발동)
        if (tag === 'U') {
          row.RecvSeq = input.recvSeq;
          row.RecvNo = input.recvNo;
        }

        // (1) Check 先 EXEC — 채번(RecvSeq/RecvNo)은 Check 내부에서만 발생(_SCOMCreateSeq/
        // _SCOMCreateNo, 143~161행, WorkingTag='A' 한정). Save는 채번하지 않으므로 A 는 여기서
        // 받은 값을, U 는 입력 키를 Save XML에 싣는다.
        const checkXml = buildRootXml({ DataBlock1: [row] });
        const checkResult = await execSp(tx, 'evdm_SSIASCustRecvCheck', mkStdIn(checkXml));
        const checkOut = parseCheckOut(checkResult, ['RecvSeq', 'RecvNo', 'Result']);

        // 차단 판정(실측, Check SP + `_SCOMMessage` 소스): Result는 코드가 아니라
        // `_TCAMessageLanguage`에서 치환된 실제 한글 메시지 문자열이다(필수입력/삭제차단 등
        // 검증 실패 시에만 채워짐, 정상 시 NULL). 빈 값이 아니면 차단.
        const resultMsg = checkOut.Result != null ? String(checkOut.Result).trim() : '';
        if (resultMsg !== '') {
          throw new BadRequestException(`서비스접수 검증 실패: ${resultMsg}`);
        }
        const recvSeq = tag === 'U' ? (input.recvSeq as number) : Number(checkOut.RecvSeq);
        const recvNo =
          tag === 'U' ? (input.recvNo as string) : checkOut.RecvNo != null ? String(checkOut.RecvNo) : '';
        if (!Number.isInteger(recvSeq) || recvSeq <= 0) {
          throw new BadRequestException('서비스접수 채번 실패: RecvSeq 생성되지 않음');
        }

        // (2) Save EXEC — Check가 채번한 RecvSeq/RecvNo를 실어 마스터(_TSIASCustRecv +
        // EVDM_TSIASCustRecv) + 업무일지(evdm_TSIASDiaryM)까지 한 번에 INSERT(177~231행).
        // ⚠ evdm_SSIASCustRecvItemSave(3번째 SP)는 호출하지 않는다 — 클래스 상단 주석 참조
        // (K-WF NotUse=1로 실운영에서도 실행되지 않는 단계, 호출해도 DataBlock2 미등록으로
        // 무성 no-op일 뿐 아니라 애초에 재현 대상 자체가 아님).
        const saveRow: Record<string, unknown> = { ...row, RecvSeq: recvSeq, RecvNo: recvNo };
        const saveXml = buildRootXml({ DataBlock1: [saveRow] });
        await execSp(tx, 'evdm_SSIASCustRecvSave', mkStdIn(saveXml));

        return { recvSeq, recvNo };
      },
      { ...opts, _mkTx: this.deps._mkTx },
    );
  }
}

import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { runInTx, execSp as realExecSp } from '../_shared/write-tx';
import { buildRootXml, parseCheckOut } from '../_shared/write-xml';

const PGM_SEQ = 2000042;

/**
 * 서비스처리(2000042 FrmSIASCustProc_evdm) 신규(WorkingTag='A') 저장 — P5.
 *
 * 실측(측정: ERP-DB-MAIN / EVDM·EVDMCommon · 2026-08-06~07 · READ-ONLY, core.prod_readonly).
 * 원화면 Save 버튼(PgmMethodSeq=2)의 138005 스텝 ExecuteSeq 순서를 그대로 재현한다:
 *
 * ① 헤더 KWF(Svc=2000173/M=2, NotUse<>1 생존 스텝만):
 *    O=2 `EVDM_SSIASCustProcCheck`(@ServiceSeq=2000177) — 검증 + **공식 채번**
 *        (`_SCOMCreateSeq('_TSIASCustProc','ProcSeq')` + `_SCOMCreateNo('SI')` → ProcNo.
 *        reception과 동일 계열 — repair-result의 raw MAX 채번과 달리 공식 채번이라
 *        sp_getapplock 직렬화가 불필요하다). `WorkingTag='A' AND Status=0` 게이트 —
 *        <Status>0</Status> 필수(B1/C1 함정 동일).
 *    O=4 `_SCOMConfirmDelete`(@ServiceSeq=2609) — 재저장 시 기존 확정행 삭제. 신규는 0행 무해.
 *    O=5 `EVDM_SSIASCustProcSave`(@2000177) — INSERT `_TSIASCustProc`(원장) +
 *        `EVDM_TSIASCustProc`(확장: RepairTime/InvoiceNoCom/PartsShipDate/ASProcCd/FileSeq/
 *        ProcPhoto) + `evdm_TSIASDiaryM`(업무일지, WorkSeq=MAX+1 그룹 채번).
 *        ISNULL 보호는 PJTSeq/Remark 뿐 → 나머지 NOT NULL 컬럼은 전부 실질 필수(REQUIRED_KEYS).
 *        메모 4종(ASState/ASCause/ASMeasure/ASWorkList)·ASCheck은 NOT NULL이지만 ''(빈문자) 허용.
 *    O=6 `_SCOMConfirmCreate`(@2609) — 🔴 화면(2000042)이 `_TCOMConfirmPgm`에 등록됨
 *        (ConfirmSeq=6390 '거래처AS처리' → ConfirmTable=`_TSIASCustProc`, IsNotUsed='0',
 *        AutoConfirm 없음): 동적 `INSERT _TSIASCustProc_Confirm` — 신규 저장마다 **확정상태
 *        행 1건(CfmCode 미확정)** 이 함께 생성된다. 전표 연동 SubSlip은 SecuSeq=6363 전용이라
 *        여기(6390)선 미호출(_TACSlip_Confirm 무영향). `_TXMLLog`는 운영에 미존재(object_id
 *        가드)라 로그 INSERT 스킵.
 * ② 투입자재/부대비매출(Svc=2000173/M=3·M=5): `EVDM_SSIASCustProcItemCheck→ItemSave`를
 *    @ServiceSeq=**2000175**(투입자재)/**2000210**(부대비매출)으로 각각 호출 — 같은 SP·같은
 *    대상 테이블(`_TSIASCustProcItem`+`EVDM_TSIASCustProcItem`)이고 DataBlock1 스키마도 동일
 *    (30컬럼). 구분은 데이터(비용구분 CostType: 투입자재 '8907|1'군 / 부대비 '8907|0'군)뿐.
 *    ★따라서 **ProcItemSeq는 두 그리드 통합 1..N 채번**이어야 PK(CompanySeq,ProcSeq,
 *    ProcItemSeq) 충돌이 없다. 키는 SP가 채번하지 않고 XML 행이 직접 공급한다(원화면 그리드
 *    DataSeq 방식) — 이 리포지토리가 부여한다.
 * ③ 작업시간(M=4): `EVDM_SSIASCustProcWorkCheck→WorkSave`(@2000176) →
 *    `_TSIASCustProcWork`(+ExtraData). ProcWorkSeq 1..N 클라이언트 채번.
 * ④ 부대비매입(Svc=2000358/M=1): `EVDM_SSIASCustProcItemBuyCheck→BuySave`(@2000357) →
 *    `EVDM_TSIASCustProcItemBuy`(전용 테이블 — ProcItemSeq 자체 1..N).
 * ⑤ 품질관리(Svc=2000409/M=1): `evdm_SSIASCustProcQcCheck→QcSave`(@2000410, **DataBlock9**)
 *    → `evdm_TSIASCustProcQc`. ProcQcSeq 1..N. (QcSave의 DELETE는 동일키 재저장 대체용 —
 *    신규는 0행.)
 *
 * 12개 SP 전부 자체 BEGIN TRAN/COMMIT 없음(실측) → 외부 단일 트랜잭션 + ROLLBACK(NET-ZERO)
 * 안전. Check 류의 차단은 CommonHeader Result 문자열(비면 통과)로 판정한다.
 * 정비지시(SS4)·수금예정(SS5)은 원화면 저장 체인에 없음(실측) — 저장 계약 자체가 없다.
 */
const HEADER_SERVICE_SEQ = 2000177;
const CONFIRM_SERVICE_SEQ = 2609;
const ITEM_SERVICE_SEQ = 2000175; // 투입자재(SS2)
const EXPENSE_SALES_SERVICE_SEQ = 2000210; // 부대비매출(SS3) — 같은 SP, 다른 @ServiceSeq
const WORK_SERVICE_SEQ = 2000176; // 작업시간(SS1)
const BUY_SERVICE_SEQ = 2000357; // 부대비매입(SS6)
const QC_SERVICE_SEQ = 2000410; // 품질관리(SS7) — DataBlock9
const XML_FLAGS = 2;
const CONFIRM_TABLE = '_TSIASCustProc';

/** 신규 헤더 필수 — _TSIASCustProc NOT NULL(실측) 중 Save가 ISNULL로 감싸지 않은 것 전부.
 * 메모류(asState/asCause/asMeasure/asWorkList)는 NOT NULL이나 빈 문자열 허용(전송은 필수). */
const REQUIRED_KEYS = [
  'custSeq',
  'recvSeq',
  'procState',
  'procDate',
  'procTitme',
  'procDeptSeq',
  'procEmpSeq',
  'itemSeq',
  'serialNo',
  'ashClass',
  'asmClass',
  'aslClass',
  'errHClass',
  'errMClass',
  'errLClass',
  'asState',
  'asCause',
  'asMeasure',
  'asWorkList',
] as const;

/** 문자 상한(max_chars 운영 실측) — OPENXML 무예외 절단 사전 차단(db-safety). */
const MAX_CHARS: Readonly<Record<string, number>> = Object.freeze({
  serialNo: 20,
  procDate: 8,
  procTitme: 4,
  invoiceNoCom: 20, // EVDM_TSIASCustProc.InvoiceNoCom nchar(40B)→20자(실측)
  partsShipDate: 8,
  lotNo: 30,
});

/** 그리드 행 공통 — U 모드에서 행별 작업 구분(A=추가/U=수정/D=삭제)과 기존 키를 싣는다.
 * (자식 Save 4종 전부 A/U/D 분기 보유 — 2026-08-23 본문 실측) */
export interface GridRowTag {
  workingTag?: 'A' | 'U' | 'D';
  /** U/D 행의 기존 키(ProcItemSeq/ProcWorkSeq/ProcQcSeq). A 행은 서버가 채번 이어붙임. */
  rowSeq?: number;
}

export interface ProcessItemRow extends GridRowTag {
  costType: number;
  itemSeq: number;
  unitSeq: number;
  qty: number;
  chargeType: number;
  currSeq: number;
  price: number;
  curAmt: number;
  curVat: number;
  totalAmt: number;
  vatRate: number;
  isInclusedVAT: number; // 0|1
  umOutType?: number;
  cctrSeq?: number;
  domAmt?: number;
  domVat?: number;
}

export interface ProcessBuyRow extends ProcessItemRow {
  custSeq: number; // 부대비매입 전용 — 거래처
}

export interface ProcessWorkRow extends GridRowTag {
  workEmpSeq: number;
  /** ⚠ 원화면 시트 메타의 필드↔라벨 역전(실측): WorkDateTo=작업시작일 라벨. 이 계약은
   * **원 컬럼명 기준**이다 — 프론트가 라벨 상태를 To=시작/Fr=종료로 매핑해 보낸다. */
  workDateTo: string; // 작업시작일(라벨) — 원 컬럼 WorkDateTo
  workDateFr: string; // 작업종료일(라벨)
  workTimeTo: string; // 작업시작시간(라벨)
  workTimeFr: string; // 작업종료시간(라벨)
  manWork: number;
  manWorkUnit: number;
  /** 작업명(AS서비스 품목) — `EVDM_TSIASCustProcWorkExtraData.ItemSeq` NOT NULL·ISNULL 미보호
   * (실측, dev71 리허설에서 NULL 위반 실증) → 행 단위 필수. */
  itemSeq: number;
  remark?: string;
}

export interface ProcessQcRow extends GridRowTag {
  isFin: number;
  qcCustSeq: number;
  wergAmt?: number;
  lossCost?: number;
  expectedLossAmt?: number;
  claimType?: string;
  claimContents?: string;
  causeType?: string;
  causeDeptSeq?: number;
  cause?: string;
  procItemSeq?: number;
  itemSeq?: number;
}

export interface ProcessWriteInput {
  // 헤더 필수(REQUIRED_KEYS 1:1)
  custSeq: number;
  recvSeq: number;
  procState: number;
  procDate: string; // YYYYMMDD
  procTitme: string; // HHMM — 원 컬럼명 오타 그대로(계약 보존)
  procDeptSeq: number;
  procEmpSeq: number;
  itemSeq: number;
  serialNo: string;
  ashClass: number;
  asmClass: number;
  aslClass: number;
  errHClass: number;
  errMClass: number;
  errLClass: number;
  asState: string;
  asCause: string;
  asMeasure: string;
  asWorkList: string;
  // 헤더 선택
  pjtSeq?: number;
  remark?: string;
  lotNo?: string;
  asCheck?: string;
  repairTime?: number;
  invoiceNoCom?: string;
  partsShipDate?: string; // YYYYMMDD
  asProcCd?: number;
  /**
   * U 모드 패스스루(2026-08-25 실측) — Save SP U 분기가 EVDM_TSIASCustProc.ProcPhoto/FileSeq 를
   * XML 값으로 **무조건 덮어쓴다**. 미전송('' / 0 고정)이면 기존 값이 소실된다
   * (운영 FileSeq≠0 6,853건·ProcPhoto 비공백 20건 — ERP-DB-MAIN/EVDM · 2026-08-25 · READ-ONLY).
   * 프론트가 조회 로드값을 그대로 되돌려 보낸다. 신규(A)는 원화면과 동일하게 ''/0.
   */
  procPhoto?: string;
  fileSeq?: number;
  // 그리드(전부 선택 — 빈 배열이면 해당 체인 생략. 원화면 Lua도 행 0건이면 체인 스킵)
  materials?: ProcessItemRow[]; // 투입자재(SS2) — @2000175
  expenses?: ProcessItemRow[]; // 부대비매출(SS3) — @2000210, ProcItemSeq는 materials와 통합 채번
  works?: ProcessWorkRow[]; // 작업시간(SS1) — @2000176
  buys?: ProcessBuyRow[]; // 부대비매입(SS6) — @2000357
  qcs?: ProcessQcRow[]; // 품질관리(SS7) — @2000410 DataBlock9
  /** 세션 사용자(감사 귀속) */
  userSeq?: number;
  /**
   * 작업 구분 — U/D 확장(2026-08-23 실측):
   * - 'A'(기본): 신규 — 기존 동작.
   * - 'U': 수정 — procSeq/procNo 필수. 헤더 U 분기(_TSIASCustProc/EVDM UPDATE) + 자식은
   *   행별 workingTag(A/U/D — 자식 Save 4종 전부 분기 보유 실측)로 처리. Confirm 은 원화면
   *   순서 그대로 Delete→(Save)→Create(확정행 재생성).
   * - 'D': 삭제 — procSeq 필수. **헤더 체인만** 실행(원화면 Del=PgmMethodSeq 4 가
   *   Svc=2000173/M=2 단일 스텝 실측). Save D 분기가 자식(_TSIASCustProcWork/Item/EVDM/
   *   ItemBuy)을 일괄 DELETE — ⚠Qc(evdm_TSIASCustProcQc)는 D 분기에 없어 잔존(원화면 동일).
   *   ConfirmDelete 가 확정행 삭제, ConfirmCreate 는 WorkingTag='D'면 조기 RETURN(실측).
   */
  workingTag?: 'A' | 'U' | 'D';
  /** U/D 대상 키. U 는 procNo 도 필수. */
  procSeq?: number;
  procNo?: string;
}

@Injectable()
export class ProcessWriteRepository {
  constructor(
    private readonly mssql: MssqlService,
    @Optional() private readonly deps: { execSp?: typeof realExecSp; _mkTx?: any } = {},
  ) {}

  async write(
    input: ProcessWriteInput,
    opts: { rollbackOnly?: boolean } = {},
  ): Promise<{ procSeq: number; procNo: string }> {
    const tag = input.workingTag ?? 'A';
    if (tag !== 'A') {
      if (!Number.isInteger(input.procSeq) || (input.procSeq as number) <= 0) {
        throw new BadRequestException(`${tag === 'U' ? '수정' : '삭제'}에는 procSeq(양수)가 필수입니다`);
      }
      if (tag === 'U' && (input.procNo == null || String(input.procNo).trim() === '')) {
        throw new BadRequestException('수정에는 procNo 가 필수입니다');
      }
    }
    if (tag !== 'D') {
      const missing = REQUIRED_KEYS.filter(
        (k) => (input as unknown as Record<string, unknown>)[k] === undefined,
      );
      if (missing.length > 0) {
        throw new BadRequestException(`서비스처리 필수 필드 누락: ${missing.join(',')}`);
      }
      const overflow = Object.entries(MAX_CHARS)
        .filter(([k, max]) => {
          const v = (input as unknown as Record<string, unknown>)[k];
          return typeof v === 'string' && v.length > max;
        })
        .map(([k, max]) => `${k}(≤${max}자)`);
      if (overflow.length > 0) {
        throw new BadRequestException(`입력 길이 초과: ${overflow.join(', ')}`);
      }
      // U 모드 자식 행: 서버가 기존 키 최대값을 모른다 — 모든 행에 rowSeq(기존 키 또는
      // 신규 부여 키) 명시 필수(원화면 그리드 DataSeq 방식과 동일하게 호출자가 채번).
      if (tag === 'U') {
        const allRows = [
          ...(input.materials ?? []),
          ...(input.expenses ?? []),
          ...(input.works ?? []),
          ...(input.buys ?? []),
          ...(input.qcs ?? []),
        ];
        if (allRows.some((r) => !Number.isInteger(r.rowSeq) || (r.rowSeq as number) <= 0)) {
          throw new BadRequestException('수정 모드에서는 모든 그리드 행에 rowSeq(양수)가 필수입니다');
        }
      }
    }

    const execSp = this.deps.execSp ?? realExecSp;
    return runInTx(
      this.mssql,
      async (tx) => {
        const mkStdIn = (xml: string, serviceSeq: number) => [
          { name: 'xmlDocument', type: sql.NVarChar(sql.MAX), value: xml },
          { name: 'xmlFlags', type: sql.Int(), value: XML_FLAGS },
          { name: 'ServiceSeq', type: sql.Int(), value: serviceSeq },
          { name: 'WorkingTag', type: sql.NVarChar(20), value: tag },
          { name: 'CompanySeq', type: sql.Int(), value: 1 },
          { name: 'LanguageSeq', type: sql.Int(), value: 1 },
          { name: 'UserSeq', type: sql.Int(), value: input.userSeq ?? 0 },
          { name: 'PgmSeq', type: sql.Int(), value: PGM_SEQ },
        ];
        /** Check 류 공통 — Result(치환된 한글 메시지)가 비어있지 않으면 차단(B1/C1 관례) */
        const assertPass = (result: sql.IProcedureResult<unknown>, label: string) => {
          const out = parseCheckOut(result as { recordsets: unknown[][] }, ['Result']);
          const msg = out.Result != null ? String(out.Result).trim() : '';
          if (msg !== '') {
            throw new BadRequestException(`서비스처리 ${label} 검증 실패: ${msg}`);
          }
        };

        // ── 삭제(D): 키 봉투만으로 헤더 체인 실행(원화면 Del 스텝 그대로) ──
        if (tag === 'D') {
          const delRow = { WorkingTag: 'D', Status: 0, ProcSeq: input.procSeq };
          const delXml = buildRootXml({ DataBlock1: [delRow] });
          const delConfirm = buildRootXml({
            DataBlock1: [
              { WorkingTag: 'D', Status: 0, TableName: CONFIRM_TABLE, CfmSeq: input.procSeq, CfmSerl: 0, CfmSubSerl: 0 },
            ],
          });
          assertPass(
            await execSp(tx, 'EVDM_SSIASCustProcCheck', mkStdIn(delXml, HEADER_SERVICE_SEQ)),
            '삭제',
          );
          assertPass(
            await execSp(tx, '_SCOMConfirmDelete', mkStdIn(delConfirm, CONFIRM_SERVICE_SEQ)),
            '확정해제',
          );
          await execSp(tx, 'EVDM_SSIASCustProcSave', mkStdIn(delXml, HEADER_SERVICE_SEQ));
          // ConfirmCreate 는 WorkingTag='D'면 조기 RETURN(실측) — 원화면 스텝 그대로 호출
          await execSp(tx, '_SCOMConfirmCreate', mkStdIn(delConfirm, CONFIRM_SERVICE_SEQ));
          return { procSeq: input.procSeq as number, procNo: input.procNo ?? '' };
        }

        // ── ① 헤더 Check — 공식 채번(ProcSeq/ProcNo, WorkingTag='A' 한정) ──
        // ⚠ 접수와 달리 처리 Check 는 `ProcSeq = @Seq + DataSeq`(실측 — 접수는 `= @Seq`)라
        //   DataSeq 를 싣지 않으면 ProcSeq 가 NULL 로 채번된다(dev71 리허설 실증). 단건이라 1.
        const header: Record<string, unknown> = {
          WorkingTag: tag,
          Status: 0,
          DataSeq: 1,
          CustSeq: input.custSeq,
          RecvSeq: input.recvSeq,
          ProcState: input.procState,
          ProcDate: input.procDate,
          ProcTitme: input.procTitme,
          ProcDeptSeq: input.procDeptSeq,
          ProcEmpSeq: input.procEmpSeq,
          ItemSeq: input.itemSeq,
          SerialNo: input.serialNo,
          ASHClass: input.ashClass,
          ASMClass: input.asmClass,
          ASLClass: input.aslClass,
          ErrHClass: input.errHClass,
          ErrMClass: input.errMClass,
          ErrLClass: input.errLClass,
          ASState: input.asState,
          ASCause: input.asCause,
          ASMeasure: input.asMeasure,
          ASWorkList: input.asWorkList,
          // EVDM_TSIASCustProc.ProcPhoto 는 NOT NULL 인데 Save SP 가 ISNULL 로 감싸지 않는다
          // (실측) — XML 에서 생략하면 NULL 로 INSERT 가 죽는다. 항상 값을 싣는다.
          // U 모드는 조회 로드값 패스스루(미전송 시 기존 값이 '' 로 소실 — 인터페이스 주석).
          ProcPhoto: input.procPhoto ?? '',
        };
        // ★게이트 개방 전 검토(2026-08-23, 운영 최근 200건 NULL율 실측): 원화면은 확장 헤더
        //   (EVDM_TSIASCustProc) 필드 전부와 LotNo/PJTSeq/Remark 를 빈 값이어도 0/''로 채운다
        //   (NULL 0건) — "미전송→NULL"이면 데이터 표현이 원화면과 달라지므로 항상 직렬화한다.
        header.PJTSeq = input.pjtSeq ?? 0;
        header.Remark = input.remark ?? '';
        header.LotNo = input.lotNo ?? '';
        header.ASCheck = input.asCheck ?? '';
        header.RepairTime = input.repairTime ?? 0;
        header.InvoiceNoCom = input.invoiceNoCom ?? '';
        header.PartsShipDate = input.partsShipDate ?? '';
        header.ASProcCd = input.asProcCd ?? 0;
        // 신규는 원화면 항상 0(실측) — U 는 조회 로드값 패스스루(FileSeq≠0 운영 6,853건 소실 방지)
        header.FileSeq = input.fileSeq ?? 0;

        // 수정(U): 대상 키를 Check XML 부터 싣는다(채번 구간은 WorkingTag='A' 전용)
        if (tag === 'U') {
          header.ProcSeq = input.procSeq;
          header.ProcNo = input.procNo;
        }
        const checkResult = await execSp(
          tx,
          'EVDM_SSIASCustProcCheck',
          mkStdIn(buildRootXml({ DataBlock1: [header] }), HEADER_SERVICE_SEQ),
        );
        const checkOut = parseCheckOut(checkResult, ['ProcSeq', 'ProcNo', 'Result']);
        const resultMsg = checkOut.Result != null ? String(checkOut.Result).trim() : '';
        if (resultMsg !== '') {
          throw new BadRequestException(`서비스처리 검증 실패: ${resultMsg}`);
        }
        const procSeq = tag === 'U' ? (input.procSeq as number) : Number(checkOut.ProcSeq);
        const procNo =
          tag === 'U' ? (input.procNo as string) : checkOut.ProcNo != null ? String(checkOut.ProcNo) : '';
        if (!Number.isInteger(procSeq) || procSeq <= 0) {
          throw new BadRequestException('서비스처리 채번 실패: ProcSeq 생성되지 않음');
        }

        // ── ① 헤더: ConfirmDelete → Save → ConfirmCreate (원화면 KWF O=4,5,6 순서) ──
        const confirmRow = {
          WorkingTag: tag,
          Status: 0,
          TableName: CONFIRM_TABLE,
          CfmSeq: procSeq,
          CfmSerl: 0,
          CfmSubSerl: 0,
        };
        const confirmXml = buildRootXml({ DataBlock1: [confirmRow] });
        await execSp(tx, '_SCOMConfirmDelete', mkStdIn(confirmXml, CONFIRM_SERVICE_SEQ));

        const saveRow = { ...header, ProcSeq: procSeq, ProcNo: procNo };
        await execSp(
          tx,
          'EVDM_SSIASCustProcSave',
          mkStdIn(buildRootXml({ DataBlock1: [saveRow] }), HEADER_SERVICE_SEQ),
        );

        await execSp(tx, '_SCOMConfirmCreate', mkStdIn(confirmXml, CONFIRM_SERVICE_SEQ));

        // 행 태그/키 해석 — A 모드: 자동 채번·전행 'A'. U 모드: rowSeq(호출자 채번) + 행별 태그.
        const rowTag = (r: GridRowTag) => (tag === 'U' ? (r.workingTag ?? 'U') : 'A');
        const rowKey = (r: GridRowTag, auto: number) => (tag === 'U' ? (r.rowSeq as number) : auto);

        // ── ② 투입자재(SS2) + 부대비매출(SS3) — 같은 테이블·ProcItemSeq 통합 채번 ──
        const mkItemRow = (r: ProcessItemRow, procItemSeq: number): Record<string, unknown> => {
          const row: Record<string, unknown> = {
            WorkingTag: rowTag(r),
            Status: 0,
            ProcSeq: procSeq,
            ProcNo: procNo,
            ProcDate: input.procDate,
            ProcItemSeq: procItemSeq,
            CostType: r.costType,
            ItemSeq: r.itemSeq,
            UnitSeq: r.unitSeq,
            Qty: r.qty,
            ChargeType: r.chargeType,
            CurrSeq: r.currSeq,
            Price: r.price,
            CurAmt: r.curAmt,
            CurVat: r.curVat,
            TotalAmt: r.totalAmt,
            VATRate: r.vatRate,
            IsInclusedVAT: r.isInclusedVAT,
            CustSeq: input.custSeq,
            // NOT NULL 실측(_TSIASCustProcItem.UMOutType / EVDM_TSIASCustProcItemBuy.
            // UMOutType·CCtrSeq — dev71 리허설 NULL 위반 실증) — 미선택은 0으로 직렬화
            // (원화면 빈 셀 = 0). undefined 로 두면 OPENXML NULL → INSERT 가 죽는다.
            UMOutType: r.umOutType ?? 0,
            CCtrSeq: r.cctrSeq ?? 0,
            // ★원화면은 DomAmt/DomVat 를 계산 없이 항상 0 저장(운영 400행 실측 — 유상 포함
            //   전건 0) — 미전송(NULL)이면 원화면과 달라지므로 0 으로 직렬화한다.
            DomAmt: r.domAmt ?? 0,
            DomVat: r.domVat ?? 0,
          };
          return row;
        };

        let itemSeqCounter = 0;
        const materials = input.materials ?? [];
        const expenses = input.expenses ?? [];
        if (materials.length > 0) {
          const rows = materials.map((r) => mkItemRow(r, rowKey(r, ++itemSeqCounter)));
          const xml = buildRootXml({ DataBlock1: rows });
          assertPass(
            await execSp(tx, 'EVDM_SSIASCustProcItemCheck', mkStdIn(xml, ITEM_SERVICE_SEQ)),
            '투입자재',
          );
          await execSp(tx, 'EVDM_SSIASCustProcItemSave', mkStdIn(xml, ITEM_SERVICE_SEQ));
        }
        if (expenses.length > 0) {
          const rows = expenses.map((r) => mkItemRow(r, rowKey(r, ++itemSeqCounter)));
          const xml = buildRootXml({ DataBlock1: rows });
          assertPass(
            await execSp(
              tx,
              'EVDM_SSIASCustProcItemCheck',
              mkStdIn(xml, EXPENSE_SALES_SERVICE_SEQ),
            ),
            '부대비매출',
          );
          await execSp(
            tx,
            'EVDM_SSIASCustProcItemSave',
            mkStdIn(xml, EXPENSE_SALES_SERVICE_SEQ),
          );
        }

        // ── ③ 작업시간(SS1) — ItemSeq(작업명)는 ExtraData NOT NULL이라 행 필수 ──
        const works = input.works ?? [];
        if (works.some((r) => !Number.isInteger(r.itemSeq) || r.itemSeq <= 0)) {
          throw new BadRequestException('작업시간 행에 작업명(ItemSeq)이 없는 행이 있습니다');
        }
        if (works.length > 0) {
          const rows = works.map((r, i) => {
            const row: Record<string, unknown> = {
              WorkingTag: rowTag(r),
              Status: 0,
              ProcSeq: procSeq,
              ProcWorkSeq: rowKey(r, i + 1),
              WorkEmpSeq: r.workEmpSeq,
              WorkDateTo: r.workDateTo,
              WorkDateFr: r.workDateFr,
              WorkTimeTo: r.workTimeTo,
              WorkTimeFr: r.workTimeFr,
              ManWork: r.manWork,
              ManWorkUnit: r.manWorkUnit,
              ItemSeq: r.itemSeq,
              // _TSIASCustProcWork.Remark NOT NULL(실측) — 빈 문자열로 직렬화
              Remark: r.remark ?? '',
            };
            return row;
          });
          const xml = buildRootXml({ DataBlock1: rows });
          assertPass(
            await execSp(tx, 'EVDM_SSIASCustProcWorkCheck', mkStdIn(xml, WORK_SERVICE_SEQ)),
            '작업시간',
          );
          await execSp(tx, 'EVDM_SSIASCustProcWorkSave', mkStdIn(xml, WORK_SERVICE_SEQ));
        }

        // ── ④ 부대비매입(SS6) — 전용 테이블, 자체 ProcItemSeq ──
        const buys = input.buys ?? [];
        if (buys.length > 0) {
          const rows = buys.map((r, i) => ({
            ...mkItemRow(r, rowKey(r, i + 1)),
            CustSeq: r.custSeq, // 매입 거래처(헤더 거래처 아님)
          }));
          const xml = buildRootXml({ DataBlock1: rows });
          assertPass(
            await execSp(tx, 'EVDM_SSIASCustProcItemBuyCheck', mkStdIn(xml, BUY_SERVICE_SEQ)),
            '부대비매입',
          );
          await execSp(tx, 'EVDM_SSIASCustProcItemBuySave', mkStdIn(xml, BUY_SERVICE_SEQ));
        }

        // ── ⑤ 품질관리(SS7) — DataBlock9 ──
        const qcs = input.qcs ?? [];
        if (qcs.length > 0) {
          const rows = qcs.map((r, i) => {
            const row: Record<string, unknown> = {
              WorkingTag: rowTag(r),
              Status: 0,
              ProcSeq: procSeq,
              ProcQcSeq: rowKey(r, i + 1),
              IsFin: r.isFin,
              QCCustSeq: r.qcCustSeq,
            };
            if (r.wergAmt !== undefined) row.WergAmt = r.wergAmt;
            if (r.lossCost !== undefined) row.LossCost = r.lossCost;
            if (r.expectedLossAmt !== undefined) row.ExpectedLossAmt = r.expectedLossAmt;
            if (r.claimType !== undefined) row.ClaimType = r.claimType;
            if (r.claimContents !== undefined) row.ClaimContents = r.claimContents;
            if (r.causeType !== undefined) row.CauseType = r.causeType;
            if (r.causeDeptSeq !== undefined) row.CauseDeptSeq = r.causeDeptSeq;
            if (r.cause !== undefined) row.Cause = r.cause;
            if (r.procItemSeq !== undefined) row.ProcItemSeq = r.procItemSeq;
            if (r.itemSeq !== undefined) row.ItemSeq = r.itemSeq;
            return row;
          });
          const xml = buildRootXml({ DataBlock9: rows });
          assertPass(
            await execSp(tx, 'evdm_SSIASCustProcQcCheck', mkStdIn(xml, QC_SERVICE_SEQ)),
            '품질관리',
          );
          await execSp(tx, 'evdm_SSIASCustProcQcSave', mkStdIn(xml, QC_SERVICE_SEQ));
        }

        return { procSeq, procNo };
      },
      { ...opts, _mkTx: this.deps._mkTx },
    );
  }
}

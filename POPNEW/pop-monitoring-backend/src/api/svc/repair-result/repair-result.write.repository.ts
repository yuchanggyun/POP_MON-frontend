import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { runInTx, execSp as realExecSp } from '../_shared/write-tx';
import { buildRootXml } from '../_shared/write-xml';

const PGM_SEQ = 2003316;

/**
 * 실측(db206, Task D1 STEP0 — EVDMCommon 메타 3종 교차확인).
 *
 * ① 화면(PgmSeq=2003316) "저장" 버튼(`_TCAPgmMethodItem.PgmMethodSeq=2`)은 실제로 **두 개의
 *    서로 다른 K-WF 오케스트레이터를 순차 호출**한다(ExecuteSeq 오름차순 실측):
 *      ExecuteSeq=4 → ServiceSeq=2002785/MethodSeq=2 (헤더 Check→Save)
 *      ExecuteSeq=5~8 → Lua로 헤더 Save 결과의 WorkProgressSeq를 품목 그리드(DataBlock3)
 *        각 행에 스탬프(`SetDataColFill(...,'WorkProgressSeq',txtWorkProgressSeq)`),
 *        품목 행이 0건이면 `GoTo('END')`로 품목 체인 자체를 건너뜀
 *      ExecuteSeq=9 → ServiceSeq=2002785/MethodSeq=4 (품목 ItemCheck→ItemSave)
 *    즉 **헤더가 먼저, 품목이 나중**이다(discovery 0727 문서 §3의 "1:ItemCheck→2:ItemSave→
 *    3:Check→4:Save→…" 순서 추정은 서로 다른 두 MethodSeq(2와 4)의 OrderSeq를 하나의 연속
 *    시퀀스로 오인한 것으로 판명 — 실제로는 MethodSeq=2 자체 OrderSeq={3,4,6(NotUse=1),
 *    7(NotUse=1)}, MethodSeq=4 자체 OrderSeq={1,2}이며 서로 별개의 KWF 캐시).
 * ② `_TCAServiceMethodKWF`(ServiceSeq=2002785,MethodSeq=2) NotUse<>1 필터 결과: OrderSeq=3
 *    (ProcessServiceSeq=2002786/ProcessMethodSeq=2=Check)→OrderSeq=4(.../3=Save) 2단만 생존
 *    (OrderSeq=6,7의 ItemCheck/ItemSave 내장 스텝은 NotUse=1로 죽음 — C1이 경고한 함정과 동일
 *    패턴, 여기선 헤더 체인 안에서 발견). MethodSeq=4는 OrderSeq=1(ProcessMethodSeq=5=
 *    ItemCheck)→2(ProcessMethodSeq=6=ItemSave) 둘 다 NotUse=0(생존).
 * ③ 4개 실행 SP 전부 `_TCAServiceMethodScript`로 @ServiceSeq=**2002786**(데이터-거래처AS
 *    정비진행결과_evdm, ServiceType=131003)에 결선 확인(오케스트레이터 2002785와는 다른 값 —
 *    B1이 경고한 "0으로 부르면 무성 no-op" 함정 회피, 반드시 2002786 사용):
 *      evdm_SSIASCustWorkOrderResultCheck(SqlScriptSeq=2003559)
 *      evdm_SSIASCustWorkOrderResultSave(SqlScriptSeq=2003560)
 *      evdm_SSIASCustWorkOrderResultItemCheck(SqlScriptSeq=2003562)
 *      evdm_SSIASCustWorkOrderResultItemSave(SqlScriptSeq=2003563)
 * ④ 4개 SP 전문 소스 실측(`sys.sql_modules.definition`): 전부 자체 COMMIT 없음(EXEC 위임 시
 *    NET-ZERO 가능). `@WorkingTag` SP 파라미터는 선언만 되고 본문에서 전혀 참조되지 않음(실질
 *    무의미 — 분기는 오직 XML CommonHeader의 행별 WorkingTag 컬럼으로 결정), 그대로 헤더의
 *    workingTag를 대표값으로 채워 넘긴다.
 * ⑤ 채번(핵심 블로커, 규명 완료) — 공식 `_SCOMCreateSeq` 미사용, 둘 다 raw MAX+1:
 *    - 헤더(Check 88~101행): `@WorkProgressSeq = MAX(WorkProgressSeq) FROM
 *      EVDM_TSIASCustWorkOrderResult WHERE CompanySeq=@CompanySeq`(0건이면 0) →
 *      `UPDATE #temp SET WorkProgressSeq=@WorkProgressSeq+DataSeq, WorkProgressSerl=
 *      @WorkProgressSeq+DataSeq WHERE WorkingTag='A' AND Status=0`. **CompanySeq 전체 범위의
 *      전역 MAX**이라 동시 웹요청 레이스 위험이 실측 그대로 확정됨 — sp_getapplock 직렬화 필수.
 *    - 품목(ItemCheck 27~43행): `@Seq = ISNULL(MAX(B.ItemSeq) FROM #temp A LEFT JOIN
 *      EVDM_TSIASCustWorkOrderResultItem B ON B.CompanySeq=@CompanySeq AND
 *      A.WorkProgressSeq=B.WorkProgressSeq, 0)` → `WorkProgressSerl=@Seq+DataSeq`(WorkingTag='A'
 *      AND Status=0만). 헤더가 만든 WorkProgressSeq를 품목 DataBlock3 각 행에 미리 채워
 *      보내야(위 ①의 Lua 스탬프와 동일 역할을 여기선 write() 자체가 수행) 이 LEFT JOIN이
 *      올바른 헤더에 스코프된다.
 * ⑥ 두 Check SP 모두 `_SCOMMessage` 검증/차단 로직이 전부 주석 처리돼 있어(소스 확인)
 *    **현재 운영 로직상 Check가 실제로 막는 케이스는 없다** — 그래도 CommonHeader의 Result
 *    컬럼이 프레임워크 표준으로 존재하므로(B1/C1 관례), 향후 SP 변경/방어적 코딩 차원에서
 *    Result 비어있지 않으면 차단하는 판정은 그대로 유지한다(브리프 STEP1 지시 그대로).
 * ⑦ 게이트: 신규(WorkingTag='A')는 `WorkingTag='A' AND Status=0`에서만 INSERT/채번 반영 —
 *    B1/C1과 동일한 Status 게이트 함정, `<Status>0</Status>` 명시 필수.
 * ⑧ 대상 테이블 PK 실측(sys.indexes): 헤더 `EVDM_TSIASCustWorkOrderResult(CompanySeq,
 *    WorkProgressSeq)`, 품목 `EVDM_TSIASCustWorkOrderResultItem(CompanySeq,WorkProgressSeq,
 *    WorkProgressSerl)`. 두 테이블 모두 트리거 없음(sys.triggers 0건 — C1의 연쇄쓰기 함정 없음).
 * ⑨ NOT NULL 실측(sys.columns, ISNULL로 감싸지 않은 INSERT SELECT 컬럼만 실질 필수):
 *    헤더 — RecvSeq, WorkOrderDate, EmpSeq, ItemSeq, LaborCost, IsFinish, FinishDate,
 *    ChargeType, CustSeq(WorkOrderSeq/WorkOrder는 nullable). 품목 — ItemSeq, Qty, Price,
 *    CurAmt, CurVat, TotalAmt, UMOutType(WHSeq는 nullable).
 * ⑩ 품목 ItemSave의 UPDATE 분기(WorkingTag='U')는 SP 소스상 `A.CustSeq`/`A.UserSeq`를
 *    참조하는데 DataBlock3 스키마(`_TCAServiceDataBlockSQL` 실측)에는 이 두 컬럼이 없다 —
 *    기존 SP 결함으로 보이며, U 모드로 호출 시 "Invalid column name" SQL 에러가 날 수 있음
 *    (기존 SP 그대로 EXEC 위임하는 것이 이 태스크 범위이므로 수정하지 않음, 호출측 책임).
 */
const SERVICE_SEQ = 2002786;
const COMPANY_SEQ = 1;
/** 실측: DataBlock1/DataBlock3 SchemaSql이 element-centric OPENXML(WITH [DataBlockN]) —
 * xmlFlags=2(XML_ELEMENT), 이 코드베이스 EXEC 화면 공통 관례와 일치. */
const XML_FLAGS = 2;

/** sp_getapplock 리소스 키 — CompanySeq=1 단일 회사 운영 전제(브리프 §Global Constraints). */
const APPLOCK_RESOURCE = 'svc_repair_result';

const HEADER_REQUIRED_KEYS = [
  'recvSeq',
  'workOrderDate',
  'empSeq',
  'itemSeq',
  'laborCost',
  'isFinish',
  'finishDate',
  'chargeType',
  'custSeq',
] as const;

const ITEM_REQUIRED_KEYS = [
  'itemSeq',
  'qty',
  'price',
  'curAmt',
  'curVat',
  'totalAmt',
  'umOutType',
] as const;

export interface RepairResultHeaderInput {
  workingTag: 'A' | 'U' | 'D';
  /** 'A'(신규)는 서버가 채번하므로 생략, 'U'/'D'(기존 행 수정/삭제)는 필수. */
  workProgressSeq?: number;
  recvSeq: number;
  workOrderDate: string;
  empSeq: number;
  itemSeq: number;
  laborCost: number;
  isFinish: string;
  finishDate: string;
  chargeType: number;
  custSeq: number;
  workOrderSeq?: number;
  workOrder?: string;
  remark?: string;
  workFrDate?: string;
  workToDate?: string;
  costType?: number;
  cCtrSeq?: number;
  custNameTxt?: string;
  workProgress?: string;
  workResult?: string;
  workDueDate?: string;
}

export interface RepairResultItemInput {
  workingTag: 'A' | 'U' | 'D';
  /** 'A'(신규)는 서버가 채번하므로 생략, 'U'/'D'는 필수. */
  workProgressSerl?: number;
  itemSeq: number;
  qty: number;
  price: number;
  curAmt: number;
  curVat: number;
  totalAmt: number;
  umOutType: number;
  whSeq?: number;
}

export interface RepairResultWriteInput {
  header: RepairResultHeaderInput;
  /** 품목 0건이면 실제 K-Studio 클라이언트 Lua(`GoTo('END')`)와 동일하게 품목 체인 자체를
   * 건너뛴다(ItemCheck/ItemSave EXEC 없음). */
  items?: RepairResultItemInput[];
  /** 세션 사용자(감사 귀속) — E2 개방 전 수정 FIX2. 미지정 시 0(기존 동작과 동일, 안전 기본값). */
  userSeq?: number;
}

export interface RepairResultWriteOutput {
  workProgressSeq: number;
  items: { workProgressSerl: number }[];
}

/** SP EXEC 결과(recordsets[0])의 모든 행에서 지정 키만 추출 — 품목 Check/Save처럼 행이
 * 여러 건(품목 수만큼) 나오는 케이스용. 공유 `parseCheckOut`(단일 첫 행만)과 달리 배열 반환. */
function parseCheckRows(
  result: { recordsets: unknown[][] },
  keys: string[],
): Record<string, unknown>[] {
  const rows = (result.recordsets?.[0] ?? []) as Record<string, unknown>[];
  return rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = row[k];
    return out;
  });
}

function resultBlockMessage(row: Record<string, unknown>): string {
  return row.Result != null ? String(row.Result).trim() : '';
}

/** 실구현: 트랜잭션 내에서 채번 레이스(§⑤)를 막기 위한 배타적 앱락. 트랜잭션 종료(commit/
 * rollback)에 자동 해제(@LockOwner='Transaction'). */
async function realGetApplock(tx: sql.Transaction): Promise<void> {
  const req = new sql.Request(tx);
  req.input('resource', sql.NVarChar(255), APPLOCK_RESOURCE);
  await req.query(
    "EXEC sp_getapplock @Resource=@resource, @LockMode='Exclusive', @LockOwner='Transaction'",
  );
}

@Injectable()
export class RepairResultWriteRepository {
  constructor(
    private readonly mssql: MssqlService,
    @Optional()
    private readonly deps: {
      execSp?: typeof realExecSp;
      getApplock?: typeof realGetApplock;
      _mkTx?: any;
    } = {},
  ) {}

  async write(
    input: RepairResultWriteInput,
    opts: { rollbackOnly?: boolean } = {},
  ): Promise<RepairResultWriteOutput> {
    const header = input?.header;
    if (!header) {
      throw new BadRequestException('정비처리결과 저장: header 필수');
    }
    const missing: string[] = HEADER_REQUIRED_KEYS.filter(
      (k) => (header as unknown as Record<string, unknown>)[k] === undefined,
    );
    if (header.workingTag !== 'A' && header.workProgressSeq === undefined) {
      missing.push('workProgressSeq');
    }
    if (missing.length > 0) {
      throw new BadRequestException(`정비처리결과 헤더 필수 필드 누락: ${missing.join(',')}`);
    }
    const items = input.items ?? [];
    items.forEach((item, idx) => {
      const itemMissing: string[] = ITEM_REQUIRED_KEYS.filter(
        (k) => (item as unknown as Record<string, unknown>)[k] === undefined,
      );
      if (item.workingTag !== 'A' && item.workProgressSerl === undefined) {
        itemMissing.push('workProgressSerl');
      }
      if (itemMissing.length > 0) {
        throw new BadRequestException(
          `정비처리결과 품목[${idx}] 필수 필드 누락: ${itemMissing.join(',')}`,
        );
      }
    });

    const execSp = this.deps.execSp ?? realExecSp;
    const getApplock = this.deps.getApplock ?? realGetApplock;

    return runInTx(
      this.mssql,
      async (tx) => {
        // 채번 레이스(§⑤) 직렬화 — 반드시 트랜잭션 시작 직후, 첫 EXEC 이전.
        await getApplock(tx);

        const mkStdIn = (xml: string) => [
          { name: 'xmlDocument', type: sql.NVarChar(sql.MAX), value: xml },
          { name: 'xmlFlags', type: sql.Int(), value: XML_FLAGS },
          { name: 'ServiceSeq', type: sql.Int(), value: SERVICE_SEQ },
          { name: 'WorkingTag', type: sql.NVarChar(20), value: header.workingTag },
          { name: 'CompanySeq', type: sql.Int(), value: COMPANY_SEQ },
          { name: 'LanguageSeq', type: sql.Int(), value: 1 },
          { name: 'UserSeq', type: sql.Int(), value: input.userSeq ?? 0 },
          { name: 'PgmSeq', type: sql.Int(), value: PGM_SEQ },
        ];

        // (1) 헤더 Check — 채번(WorkingTag='A'일 때만 WorkProgressSeq 반영, §⑤/⑦).
        // ⚠ STEP3 db206 TRAN-ROLLBACK 실측(브리프에 없던 신규 함정): `_SCAOpenXmlToTemp` 소스
        // 실측 결과 `DataSeq`는 프레임워크가 배치 내 행 순번으로 자동 채우는 컬럼이 아니라
        // CommonHeader(`WorkingTag,IDX_NO,DataSeq,Selected,Status,Result,ROW_IDX`)의 일부로
        // **XML에서 직접 공급해야 하는 값**이다(B1/C1이 "프레임워크 표준 자동 채움"으로 추정한
        // 것은 오기 — 그 화면들은 DataSeq를 실제로 쓰지 않아 드러나지 않았을 뿐). 이걸 빠뜨리면
        // Check의 `WorkProgressSeq = @WorkProgressSeq + DataSeq` 연산이 `int + NULL = NULL`이
        // 되어 채번이 조용히 실패한다(실측: WorkProgressSeq=None 확인, 에러 없음). 1-based로
        // 배치 내 행 순번을 명시한다.
        const headerRow: Record<string, unknown> = {
          WorkingTag: header.workingTag,
          Status: 0,
          DataSeq: 1,
          RecvSeq: header.recvSeq,
          WorkOrderDate: header.workOrderDate,
          EmpSeq: header.empSeq,
          ItemSeq: header.itemSeq,
          LaborCost: header.laborCost,
          IsFinish: header.isFinish,
          FinishDate: header.finishDate,
          ChargeType: header.chargeType,
          CustSeq: header.custSeq,
        };
        if (header.workProgressSeq !== undefined) headerRow.WorkProgressSeq = header.workProgressSeq;
        if (header.workOrderSeq !== undefined) headerRow.WorkOrderSeq = header.workOrderSeq;
        if (header.workOrder !== undefined) headerRow.WorkOrder = header.workOrder;
        if (header.remark !== undefined) headerRow.Remark = header.remark;
        if (header.workFrDate !== undefined) headerRow.WorkFrDate = header.workFrDate;
        if (header.workToDate !== undefined) headerRow.WorkToDate = header.workToDate;
        if (header.costType !== undefined) headerRow.CostType = header.costType;
        if (header.cCtrSeq !== undefined) headerRow.CCtrSeq = header.cCtrSeq;
        if (header.custNameTxt !== undefined) headerRow.CustNameTxt = header.custNameTxt;
        if (header.workProgress !== undefined) headerRow.WorkProgress = header.workProgress;
        if (header.workResult !== undefined) headerRow.WorkResult = header.workResult;
        if (header.workDueDate !== undefined) headerRow.WorkDueDate = header.workDueDate;

        const headerCheckXml = buildRootXml({ DataBlock1: [headerRow] });
        const headerCheckRes = await execSp(
          tx,
          'evdm_SSIASCustWorkOrderResultCheck',
          mkStdIn(headerCheckXml),
        );
        const headerCheckOut = parseCheckRows(headerCheckRes, ['WorkProgressSeq', 'Result'])[0] ?? {};
        const headerBlockMsg = resultBlockMessage(headerCheckOut);
        if (headerBlockMsg !== '') {
          throw new BadRequestException(`정비처리결과 헤더 검증 실패: ${headerBlockMsg}`);
        }

        let workProgressSeq: number;
        if (header.workingTag === 'A') {
          workProgressSeq = Number(headerCheckOut.WorkProgressSeq);
          if (!Number.isInteger(workProgressSeq) || workProgressSeq <= 0) {
            throw new BadRequestException('정비처리결과 헤더 채번 실패: WorkProgressSeq 생성되지 않음');
          }
        } else {
          workProgressSeq = header.workProgressSeq as number;
        }

        // (2) 헤더 Save — Check가 채번한 WorkProgressSeq를 반영.
        const headerSaveRow = { ...headerRow, WorkProgressSeq: workProgressSeq };
        const headerSaveXml = buildRootXml({ DataBlock1: [headerSaveRow] });
        await execSp(tx, 'evdm_SSIASCustWorkOrderResultSave', mkStdIn(headerSaveXml));

        const itemResults: { workProgressSerl: number }[] = [];
        if (items.length > 0) {
          // (3) 품목 Check — 헤더가 방금 채번한 WorkProgressSeq를 각 행에 실어 보내야
          // ItemCheck의 LEFT JOIN(§⑤)이 올바른 헤더로 스코프된다(K-Studio 클라이언트가
          // Lua로 하는 것과 동일 역할).
          // DataSeq(§주석): 품목도 1-based 배치 내 행 순번을 명시해야 ItemCheck의
          // `WorkProgressSerl = @Seq + DataSeq` 채번이 NULL이 되지 않는다(헤더와 동일 함정).
          const itemCheckRows = items.map((item, idx) => {
            const row: Record<string, unknown> = {
              WorkingTag: item.workingTag,
              Status: 0,
              DataSeq: idx + 1,
              WorkProgressSeq: workProgressSeq,
              ItemSeq: item.itemSeq,
              Qty: item.qty,
              Price: item.price,
              CurAmt: item.curAmt,
              CurVat: item.curVat,
              TotalAmt: item.totalAmt,
              UMOutType: item.umOutType,
            };
            if (item.workProgressSerl !== undefined) row.WorkProgressSerl = item.workProgressSerl;
            if (item.whSeq !== undefined) row.WHSeq = item.whSeq;
            return row;
          });
          const itemCheckXml = buildRootXml({ DataBlock3: itemCheckRows });
          const itemCheckRes = await execSp(
            tx,
            'evdm_SSIASCustWorkOrderResultItemCheck',
            mkStdIn(itemCheckXml),
          );
          const itemCheckOut = parseCheckRows(itemCheckRes, ['WorkProgressSerl', 'Result']);

          const itemSaveRows = items.map((item, idx) => {
            const checked = itemCheckOut[idx] ?? {};
            const blockMsg = resultBlockMessage(checked);
            if (blockMsg !== '') {
              throw new BadRequestException(`정비처리결과 품목[${idx}] 검증 실패: ${blockMsg}`);
            }
            let workProgressSerl: number;
            if (item.workingTag === 'A') {
              workProgressSerl = Number(checked.WorkProgressSerl);
              if (!Number.isInteger(workProgressSerl) || workProgressSerl <= 0) {
                throw new BadRequestException(
                  `정비처리결과 품목[${idx}] 채번 실패: WorkProgressSerl 생성되지 않음`,
                );
              }
            } else {
              workProgressSerl = item.workProgressSerl as number;
            }
            itemResults.push({ workProgressSerl });
            const row: Record<string, unknown> = {
              WorkingTag: item.workingTag,
              Status: 0,
              DataSeq: idx + 1,
              WorkProgressSeq: workProgressSeq,
              WorkProgressSerl: workProgressSerl,
              ItemSeq: item.itemSeq,
              Qty: item.qty,
              Price: item.price,
              CurAmt: item.curAmt,
              CurVat: item.curVat,
              TotalAmt: item.totalAmt,
              UMOutType: item.umOutType,
            };
            if (item.whSeq !== undefined) row.WHSeq = item.whSeq;
            return row;
          });

          // (4) 품목 Save.
          const itemSaveXml = buildRootXml({ DataBlock3: itemSaveRows });
          await execSp(tx, 'evdm_SSIASCustWorkOrderResultItemSave', mkStdIn(itemSaveXml));
        }

        return { workProgressSeq, items: itemResults };
      },
      { ...opts, _mkTx: this.deps._mkTx },
    );
  }
}

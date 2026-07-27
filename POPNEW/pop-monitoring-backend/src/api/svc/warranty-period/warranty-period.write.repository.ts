import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { runInTx, execSp as realExecSp } from '../_shared/write-tx';
import { buildRootXml } from '../_shared/write-xml';

const PGM_SEQ = 2002688;

/**
 * 실측(db206, EVDMCommon.._TCAServiceMethodScript): ServiceSeq=2000248
 * (데이터-판매보증기간관리_evdm)의 MethodSeq=2(체크)→evdm_SSIASAssureCheck,
 * MethodSeq=3(저장)→evdm_SSIASAssureSave 로 결선되어 있다(_TCASQLScripts.SqlScriptID로 교차확인).
 * 두 SP는 공통 헬퍼 `_SCAOpenXmlToTemp`로 @xmlDocument를 파싱하는데, 이 헬퍼는
 * CompanySeq=0(강제)+@ServiceSeq(호출측 전달값)+DataBlock='DataBlock1' 키로
 * EVDMCommon.._TCAServiceDataBlockSQL에서 CrTableSql/SchemaSql을 찾는다.
 * ⚠@ServiceSeq=0으로 부르면(조회 SP evdm_SSIASAssureQuery와 달리 이 두 SP는 자체 OPENXML이
 * 아니라 헬퍼 경유라) 그 키의 행이 없어 @@ROWCOUNT=0 → 그냥 RETURN — 임시테이블에
 * WorkingTag 외 컬럼이 전혀 추가되지 않고 XML 파싱도 수행되지 않는다(에러 없이 조용히
 * 아무 일도 안 함 — 매우 위험한 함정). 반드시 ServiceSeq=2000248을 전달해야 한다.
 */
const SERVICE_SEQ = 2000248;
const COMPANY_SEQ = 1;

/**
 * 실측: _TCAServiceDataBlockSQL(ServiceSeq=2000248, DataBlock1)의 SchemaSql이
 * `FROM OPENXML(@docHandle, N'/ROOT/DataBlock1', @xmlFlags) WITH #EVDM_TSIASAssure`
 * (임시테이블 실제 컬럼 스키마 그대로 매핑) 형태이며, buildRootXml이 만드는 XML은
 * `<DataBlock1><Field>값</Field>...</DataBlock1>` — 자식 원소(element) 중심 구조다.
 * 따라서 @xmlFlags=2(XML_ELEMENT)여야 한다. 같은 화면의 조회 SP
 * evdm_SSIASAssureQuery용 기존 운영 repository(warranty-period.repository.ts)도
 * 동일하게 xmlFlags=2를 쓴다(이 코드베이스 EXEC 화면 공통 관례).
 */
const XML_FLAGS = 2;

export interface WarrantyWriteInput {
  mode: 'update' | 'delete';
  assureSeq: number;
  assureDateFr?: string;
  assureDateTo?: string;
  remark?: string;
  /**
   * 실측(db206 TRAN-ROLLBACK 프로브, AssureSeq=10598로 확인): evdm_SSIASAssureSave의
   * UPDATE 분기는 `SET BuyerSellDate = A.BuyerSellDate, BuyerCustSeq = A.BuyerCustSeq`를
   * 무조건 실행한다 — XML에 이 두 필드를 안 실으면(temp 컬럼 NULL) 기존 값이 그대로
   * NULL로 덮여 지워진다(실제로 BuyerCustSeq=40131 → 생략 UPDATE → NULL 확인, 롤백 원복 확인).
   * UpdateWarrantyDto에는 이미 두 필드가 존재 — 호출자(service.update)가 현재값+수정값을
   * 항상 채워 보내야 한다(부분 PATCH가 아니라 5필드 전체 대체 semantics).
   */
  buyerSellDate?: string;
  buyerCustSeq?: string;
}

@Injectable()
export class WarrantyWriteRepository {
  constructor(
    private readonly mssql: MssqlService,
    @Optional() private readonly deps: { execSp?: typeof realExecSp; _mkTx?: any } = {},
  ) {}

  async write(
    input: WarrantyWriteInput,
    opts: { rollbackOnly?: boolean } = {},
  ): Promise<{ ok: boolean }> {
    // 가드(리뷰 반영): Save SP의 UPDATE는 전체-대체(부분 PATCH 아님) — 5필드 중 하나라도
    // 생략(undefined)되면 write() 아래 로직이 `?? ''`/`?? '0'`으로 조용히 기본값을 채워
    // 실 데이터를 blank/NULL로 손상시킬 수 있다(실측 확인, report §STEP0 발견4). 트랜잭션을
    // 열기 전에 즉시 거부한다. 빈 문자열('')은 사용자가 명시적으로 비운 것이므로 허용 —
    // undefined(누락)만 거부한다.
    if (input.mode === 'update') {
      const required: [string, string | undefined][] = [
        ['assureDateFr', input.assureDateFr],
        ['assureDateTo', input.assureDateTo],
        ['remark', input.remark],
        ['buyerSellDate', input.buyerSellDate],
        ['buyerCustSeq', input.buyerCustSeq],
      ];
      const missing = required.filter(([, v]) => v === undefined).map(([k]) => k);
      if (missing.length > 0) {
        throw new BadRequestException(
          `update는 전체 필드 필수: assureDateFr,assureDateTo,remark,buyerSellDate,buyerCustSeq (누락: ${missing.join(',')})`,
        );
      }
    }
    const execSp = this.deps.execSp ?? realExecSp;
    return runInTx(
      this.mssql,
      async (tx) => {
        const workingTag = input.mode === 'delete' ? 'D' : 'U';
        // 실측(db206 TRAN-ROLLBACK 프로브): Save SP의 UPDATE/DELETE 분기는 둘 다
        // `IF EXISTS (... WHERE WorkingTag = 'U'/'D' AND Status = 0)` 게이트를 통과해야
        // 실행된다. XML에 <Status>를 아예 안 실으면 temp테이블 Status 컬럼이 NULL로 남아
        // 이 게이트를 통과하지 못한다 — 에러 없이 조용히 아무 행도 안 바뀜(확인됨).
        // 반드시 Status=0을 명시적으로 실어야 한다.
        const row: Record<string, unknown> = {
          AssureSeq: input.assureSeq,
          WorkingTag: workingTag,
          Status: 0,
        };
        if (input.mode === 'update') {
          row.AssureDateFr = input.assureDateFr ?? '';
          row.AssureDateTo = input.assureDateTo ?? '';
          row.Remark = input.remark ?? '';
          row.BuyerSellDate = input.buyerSellDate ?? '';
          row.BuyerCustSeq = input.buyerCustSeq ?? '0';
        }
        const xml = buildRootXml({ DataBlock1: [row] });
        const stdIn = [
          { name: 'xmlDocument', type: sql.NVarChar(sql.MAX), value: xml },
          { name: 'xmlFlags', type: sql.Int(), value: XML_FLAGS },
          { name: 'ServiceSeq', type: sql.Int(), value: SERVICE_SEQ },
          { name: 'WorkingTag', type: sql.NVarChar(20), value: workingTag },
          { name: 'CompanySeq', type: sql.Int(), value: COMPANY_SEQ },
          { name: 'LanguageSeq', type: sql.Int(), value: 1 },
          { name: 'UserSeq', type: sql.Int(), value: 0 },
          { name: 'PgmSeq', type: sql.Int(), value: PGM_SEQ },
        ];
        await execSp(tx, 'evdm_SSIASAssureCheck', stdIn);
        await execSp(tx, 'evdm_SSIASAssureSave', stdIn);
        return { ok: true };
      },
      { ...opts, _mkTx: this.deps._mkTx },
    );
  }
}

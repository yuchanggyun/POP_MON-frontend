import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { executeWithTimeout } from 'src/common/utils/sp-timeout.util';
import { MmOutReqItemQueryDto } from './dto/request';
import {
  FactUnitRow,
  MmOutReqItemCountResult,
  MmOutReqItemFetchResult,
  MmOutReqItemRepository,
} from './mm-out-req-item.repository';
import {
  CODE_HELP_DEF_QUERY_OPTION,
  CODE_HELP_KEYWORD_ALL,
  DeptRow,
  EmpRow,
  MM_OUT_REQ_ITEM_COMPANY_SEQ,
  MM_OUT_REQ_ITEM_PGM_SEQ,
  MM_OUT_REQ_ITEM_SP_WHITELIST,
  MM_OUT_REQ_ITEM_SP_TOP_N,
  MM_OUT_REQ_ITEM_TIMEOUT_MS,
  MmOutReqItemWhitelistedSp,
  RawDeptRow,
  RawEmpRow,
  RawWarehouseRow,
  WarehouseRow,
  assertMmOutReqItemSpWhitelisted,
  buildEnvelope,
  escapeLikeLiteral,
  mapDeptRow,
  mapEmpRow,
  mapMmOutReqItemRow,
  mapWarehouseRow,
  RawMmOutReqItemRow,
} from './mm-out-req-item.util';
import {
  MM_OUT_REQ_ITEM_COUNT_SQL,
  MM_OUT_REQ_ITEM_COUNT_TIMEOUT_MS,
  MM_OUT_REQ_ITEM_SCAN_WIDTH_SQL,
  MM_OUT_REQ_ITEM_SCAN_WIDTH_TIMEOUT_MS,
} from './mm-out-req-item.count.util';

/**
 * ★ S-08 — 조회 본체 SP에는 **요청별 실행 상한**을 건다.
 *
 * 이전 주석("풀 전역 설정을 따른다. mssql Request에는 개별 timeout 속성이 없다")은
 * 절반만 맞았다. 속성은 없지만 `Promise.race` + `request.cancel()`로 요청별 상한을
 * 만들 수 있다(참조 구현 `frontend/lib/ksXml.mjs:187`). 전역 풀 상한은
 * ① 전 화면 공통값이라 화면별 특성을 못 담고 ② 사용자에게 사유를 못 알려준다.
 *
 * 코드헬프 SP는 대상이 아니다 — 최대 1.75초짜리라 방어선이 필요 없다.
 */
/** 이 시간을 넘으면 warn 로그 (§4 P5) */
const SLOW_SP_WARN_MS = 3_000;

@Injectable()
export class MmOutReqItemProcRepository extends MmOutReqItemRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(MmOutReqItemProcRepository.name);
  }

  /** 표준 봉투 SP 실행 (조회 본체) */
  private async execEnvelopeSp(
    spName: MmOutReqItemWhitelistedSp,
    fields: Record<string, unknown>,
  ): Promise<{ result: sql.IProcedureResult<unknown>; elapsedMs: number }> {
    assertMmOutReqItemSpWhitelisted(spName);
    const entry = MM_OUT_REQ_ITEM_SP_WHITELIST[spName];
    if (!('serviceSeq' in entry)) {
      throw new Error(`Not an envelope SP: ${spName}`);
    }

    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), buildEnvelope(fields));
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, entry.serviceSeq);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, MM_OUT_REQ_ITEM_COMPANY_SEQ);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    // ★ SP 내부 IF @PgmSeq IN (5536,5538) 분기 회피 — 반드시 원화면 PgmSeq 고정
    request.input('PgmSeq', sql.Int, MM_OUT_REQ_ITEM_PGM_SEQ);
    // ★ `_WEB` 사본 전용 파라미터 — SQL이 직접 자른다(S-10). 앱 절단 아님.
    //   사본에 기본값(6000)이 있어 미전달도 동작하지만, 앱이 `atCap`을 판정하려면
    //   **앱이 아는 값과 SQL이 쓰는 값이 같아야** 하므로 명시 전달한다.
    if (MM_OUT_REQ_ITEM_SP_TOP_N !== null) {
      request.input('TopN', sql.Int, MM_OUT_REQ_ITEM_SP_TOP_N);
    }

    const startedAt = Date.now();
    // ★ S-08 요청별 상한 — 초과 시 서버측 실행까지 cancel 한다.
    //   Promise만 버리면 DB는 계속 돌며 커넥션과 CPU를 문다. 그건 방어가 아니다.
    const result = await executeWithTimeout(
      request,
      spName,
      MM_OUT_REQ_ITEM_TIMEOUT_MS,
    );
    const elapsedMs = Date.now() - startedAt;

    const payload = {
      event: 'pop-mm-out-req-item.sp',
      sp: spName,
      elapsedMs,
      timeoutMs: MM_OUT_REQ_ITEM_TIMEOUT_MS,
      rows: (result.recordsets as unknown[][]).map((r) => r.length),
    };
    if (elapsedMs > SLOW_SP_WARN_MS) {
      this.logger.warn(payload, 'SP slow (>3s)');
    } else {
      this.logger.debug(payload, 'SP executed');
    }
    return { result, elapsedMs };
  }

  /**
   * 코드헬프 SP 실행 (표준 코드헬프 시그니처).
   *
   * ★ SP마다 동작하는 파라미터가 다르다 — 실측으로 확정한 값만 쓴다.
   *   FactUnit  : DefQueryOption=1, Keyword=''   (기존 운영 값)
   *   Dept/Emp/WH: DefQueryOption=0, Keyword='%' (빈 Keyword면 전 조합 0행)
   */
  private async execCodeHelpSp(
    spName: MmOutReqItemWhitelistedSp,
    opts: {
      defQueryOption?: number;
      keyword?: string;
      pageCount?: number;
    } = {},
  ): Promise<sql.IProcedureResult<unknown>> {
    assertMmOutReqItemSpWhitelisted(spName);
    const entry = MM_OUT_REQ_ITEM_SP_WHITELIST[spName];
    if (!('codeHelpSeq' in entry)) {
      throw new Error(`Not a codehelp SP: ${spName}`);
    }
    const request = this.mssql.request();
    request.input('WorkingTag', sql.NVarChar(1), 'Q');
    request.input('LanguageSeq', sql.Int, 1);
    request.input('CodeHelpSeq', sql.Int, entry.codeHelpSeq);
    request.input('DefQueryOption', sql.Int, opts.defQueryOption ?? 1);
    request.input('CodeHelpType', sql.TinyInt, 1);
    request.input('PageCount', sql.Int, opts.pageCount ?? 5000);
    request.input('CompanySeq', sql.Int, MM_OUT_REQ_ITEM_COMPANY_SEQ);
    request.input('Keyword', sql.NVarChar(50), opts.keyword ?? '');
    request.input('Param1', sql.NVarChar(50), '');
    request.input('Param2', sql.NVarChar(50), '');
    request.input('Param3', sql.NVarChar(50), '');
    request.input('Param4', sql.NVarChar(50), '');

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-mm-out-req-item.codehelp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: result.recordset?.length ?? 0,
      },
      'CodeHelp executed',
    );
    return result;
  }

  /** Dept/Emp/WH 공통 옵션 */
  private codeHelpOpts(keyword?: string) {
    return {
      defQueryOption: CODE_HELP_DEF_QUERY_OPTION,
      keyword: keyword && keyword.length > 0 ? keyword : CODE_HELP_KEYWORD_ALL,
    };
  }

  async fetchFactUnits(): Promise<FactUnitRow[]> {
    const result = await this.execCodeHelpSp('_SCACodeHelpFactUnit');
    const rows = (result.recordset ?? []) as {
      FactUnit: number;
      FactUnitName: string;
    }[];
    return rows.map((r) => ({
      factUnit: r.FactUnit,
      factUnitName: (r.FactUnitName ?? '').trim(),
    }));
  }

  async fetchDepts(): Promise<DeptRow[]> {
    const result = await this.execCodeHelpSp(
      '_SCACodeHelpDept',
      this.codeHelpOpts(),
    );
    return ((result.recordset ?? []) as RawDeptRow[]).map(mapDeptRow);
  }

  async fetchEmps(keyword: string): Promise<EmpRow[]> {
    // 사원 2,936행/1.75초 — 키워드로 좁힌다. 서비스가 최소 길이를 강제한다.
    // ★ QA Q10: 키워드의 와일드카드를 이스케이프하지 않으면 `%` 한 글자로
    //   `%%%` 가 되어 2,936건 전량이 유출된다. 리터럴화 후 감싼다.
    const safe = escapeLikeLiteral(keyword);
    const result = await this.execCodeHelpSp(
      '_SCACodeHelpEmp',
      this.codeHelpOpts(`%${safe}%`),
    );
    return ((result.recordset ?? []) as RawEmpRow[]).map(mapEmpRow);
  }

  async fetchWarehouses(): Promise<WarehouseRow[]> {
    const result = await this.execCodeHelpSp(
      '_SCACodeHelpWH',
      this.codeHelpOpts(),
    );
    return ((result.recordset ?? []) as RawWarehouseRow[]).map(mapWarehouseRow);
  }

  /**
   * ★ 사전 COUNT — 적재 조인을 복제한 `COUNT(*)`.
   *
   * SP 와 **같은 파라미터 이름**을 쓴다. 이름이 어긋나면 조건이 조용히 빠져
   * COUNT 가 과대추정으로 흐르고, 게이트가 필요 이상으로 막게 된다.
   * 문자열 조건은 조회 본체와 동일하게 LIKE 이스케이프를 적용한다(Q8).
   */
  /**
   * 스캔폭 W 측정. `countRows` 와 **같은 바인딩 규칙**을 쓴다 —
   * 한쪽만 가공하면 두 질의가 다른 모집단을 보게 된다.
   */
  async countScanWidth(
    query: MmOutReqItemQueryDto,
  ): Promise<MmOutReqItemCountResult> {
    const lk = (v: string | undefined): string =>
      v ? escapeLikeLiteral(v) : '';

    const request = this.mssql.request();
    request.input('ReqDate', sql.NVarChar(8), query.reqDate ?? '');
    request.input('ReqDateTo', sql.NVarChar(8), query.reqDateTo ?? '');
    request.input('FactUnit', sql.Int, query.factUnit ?? 0);
    request.input('OutReqNo', sql.NVarChar(12), lk(query.outReqNo));
    request.input('DeptSeq', sql.Int, query.deptSeq ?? 0);
    request.input('EmpSeq', sql.Int, query.empSeq ?? 0);
    request.input('UseType', sql.Int, query.useType ?? 0);
    request.input('IsReturn', sql.NVarChar(1), query.isReturn ?? '');
    request.input('WorkCenterSeq', sql.Int, query.workCenterSeq ?? 0);

    const startedAt = Date.now();
    const result = await executeWithTimeout<{ n: number }>(
      request,
      MM_OUT_REQ_ITEM_SCAN_WIDTH_SQL,
      MM_OUT_REQ_ITEM_SCAN_WIDTH_TIMEOUT_MS,
      { mode: 'query', label: 'mm-out-req-item.scan-width' },
    );
    const elapsedMs = Date.now() - startedAt;
    const n = result.recordset?.[0]?.n;
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      throw new Error(
        '스캔폭 측정이 행수를 돌려주지 않았습니다 (mm-out-req-item.scan-width)',
      );
    }
    return { rows: n, elapsedMs };
  }

  async countRows(
    query: MmOutReqItemQueryDto,
  ): Promise<MmOutReqItemCountResult> {
    const lk = (v: string | undefined): string =>
      v ? escapeLikeLiteral(v) : '';

    const request = this.mssql.request();
    // CompanySeq 는 바인딩하지 않는다 — COUNT SQL 에 리터럴로 들어간다.
    // 파라미터로 넘기면 실행계획이 스캔으로 떨어져 게이트가 90초짜리가 된다
    // (count.util 상단 실측표 참조).
    request.input('ReqDate', sql.NVarChar(8), query.reqDate ?? '');
    request.input('ReqDateTo', sql.NVarChar(8), query.reqDateTo ?? '');
    request.input('FactUnit', sql.Int, query.factUnit ?? 0);
    request.input('OutReqNo', sql.NVarChar(12), lk(query.outReqNo));
    request.input('DeptSeq', sql.Int, query.deptSeq ?? 0);
    request.input('EmpSeq', sql.Int, query.empSeq ?? 0);
    request.input('UseType', sql.Int, query.useType ?? 0);
    request.input('IsReturn', sql.NVarChar(1), query.isReturn ?? '');
    request.input('WorkOrderNo', sql.NVarChar(20), lk(query.workOrderNo));
    request.input('WorkDate', sql.NVarChar(8), query.workDate ?? '');
    request.input('WorkDateTo', sql.NVarChar(8), query.workDateTo ?? '');
    request.input('ProdPlanNo', sql.NVarChar(30), lk(query.prodPlanNo));
    request.input('WorkCenterSeq', sql.Int, query.workCenterSeq ?? 0);
    request.input('ModelFrom', sql.Int, query.modelFrom ?? 0);
    request.input('ModelTo', sql.Int, query.modelTo ?? 0);

    const startedAt = Date.now();
    const result = await executeWithTimeout(
      request,
      MM_OUT_REQ_ITEM_COUNT_SQL,
      MM_OUT_REQ_ITEM_COUNT_TIMEOUT_MS,
      { mode: 'query', label: 'mm-out-req-item.pre-count' },
    );
    const elapsedMs = Date.now() - startedAt;
    // ★ 빈 결과를 0으로 읽으면 **게이트가 열린다**(fail-open).
    //   COUNT(*)는 어떤 조건에서도 행 1개를 돌려준다 — 비어 있다면 정상이 아니다.
    //   여기서 삼키지 않고 던져 서비스가 조회를 막게 한다.
    const n = (result.recordset?.[0] as { n?: number } | undefined)?.n;
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      throw new Error(
        '사전 COUNT가 행수를 돌려주지 않았습니다 (mm-out-req-item.pre-count)',
      );
    }
    const rows = n;

    this.logger.debug(
      {
        event: 'pop-mm-out-req-item.count',
        rows,
        elapsedMs,
        factUnit: query.factUnit,
      },
      'pre-count executed',
    );
    return { rows, elapsedMs };
  }

  async fetchRows(
    query: MmOutReqItemQueryDto,
  ): Promise<MmOutReqItemFetchResult> {
    // SP OPENXML WITH 절과 1:1 대응하는 필드명으로 봉투를 조립한다.
    // (recon §3.5 — 노드명이 다르면 조건이 조용히 무시된다)
    // ★ QA Q8: SP가 `LIKE @p + '%'` 로 쓰는 문자열 조건은 와일드카드를 리터럴화한다.
    //   안 하면 `%`·`_` 입력 시 조건이 조용히 무효화된다.
    const lk = (v: string | undefined): string =>
      v ? escapeLikeLiteral(v) : '';

    const { result, elapsedMs } = await this.execEnvelopeSp(
      'EVDM_SPDMMOutReqItemListQuery_WEB',
      {
        ReqDate: query.reqDate ?? '',
        ReqDateTo: query.reqDateTo ?? '',
        OutReqNo: lk(query.outReqNo),
        DeptSeq: query.deptSeq ?? 0,
        EmpSeq: query.empSeq ?? 0,
        WorkOrderNo: lk(query.workOrderNo),
        ProcName: lk(query.procName),
        WorkDate: query.workDate ?? '',
        WorkDateTo: query.workDateTo ?? '',
        ItemName: lk(query.itemName),
        ItemNo: lk(query.itemNo),
        // ProgStatus는 코드(int) — 선언 타입(NVARCHAR)에 속아 문자열을 넣으면 SP가 500
        ProgStatus: query.progStatus ?? 0,
        UseType: query.useType ?? 0,
        IsReturn: query.isReturn ?? '',
        FactUnit: query.factUnit ?? 0,
        // PJTName / PJTNo 는 제거했다 — 2026년 30만 행 중 PJTSeq 실값 0건이라
        // 어떤 값을 넣어도 항상 0행이다(QA Q4). 노출하면 "걸렀는데 0건" 오독을 부른다.
        InWHSeq: query.inWHSeq ?? 0,
        OutWHSeq: query.outWHSeq ?? 0,
        ProdPlanNo: lk(query.prodPlanNo),
        WorkCenterSeq: query.workCenterSeq ?? 0,
        WorkCenterName: lk(query.workCenterName),
        // ItemClassName / DelvCustSeq 는 SP가 조건으로 쓰지 않는다(주석처리·미사용).
        // MatOutType 은 원화면 조회조건에 없고 실데이터가 전량 NULL 이라 항상 0행이다.
        // 셋 다 계약에서 제외한다. (recon §3.5b·§3.7)
        //
        // ★ 호기 — SP 선언은 NVARCHAR(100)이나 WHERE는 `@ModelFrom = 0` int 비교다(QA Q2).
        //   비숫자를 넣으면 500. 그리고 ISNULL 기본값이 **비대칭**이다(설계자1 N2):
        //     ModelFrom → ''  /  ModelTo → 0
        //   미지정 시 SP 기본값과 같게 맞춘다. 지정 시엔 숫자만 통과(DTO가 강제).
        //   ※ Q4에서 제거하지 않은 이유: G5 실측상 사업장에 따라 데이터가 있다
        //     (FU=2 14,257행 · FU=3 15,842행 비0). FU=4만 보고 무효 판정하면 오판.
        ModelFrom: query.modelFrom ?? '',
        ModelTo: query.modelTo ?? 0,
        ProductDate: query.productDate ?? '',
        ProductDateTo: query.productDateTo ?? '',
        // ★ 미체크는 반드시 '0' — 빈 문자열이면 '1'(체크)과 같은 결과가 된다
        DBProductDateCheck: query.dbProductDateCheck ?? '0',
      },
    );

    const raw = (result.recordset ?? []) as RawMmOutReqItemRow[];
    return { rows: raw.map(mapMmOutReqItemRow), elapsedMs };
  }
}

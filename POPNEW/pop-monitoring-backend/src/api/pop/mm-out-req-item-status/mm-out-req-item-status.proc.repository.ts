import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { executeWithTimeout } from 'src/common/utils/sp-timeout.util';
import { MmOutReqItemStatusQueryDto } from './dto/request';
import {
  FactUnitRow,
  MmOutReqItemStatusCountResult,
  MmOutReqItemStatusFetchResult,
  MmOutReqItemStatusRepository,
} from './mm-out-req-item-status.repository';
import {
  MM_OUT_REQ_ITEM_STATUS_COUNT_SQL,
  MM_OUT_REQ_ITEM_STATUS_COUNT_TIMEOUT_MS,
} from './mm-out-req-item-status.count.util';
import {
  MM_OUT_REQ_ITEM_STATUS_PGM_SEQ,
  MM_OUT_REQ_ITEM_STATUS_SP_TOP_N,
  MM_OUT_REQ_ITEM_STATUS_SP_WHITELIST,
  MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS,
  MmOutReqItemStatusWhitelistedSp,
  assertMmOutReqItemStatusSpWhitelisted,
  buildEnvelope,
  mapMmOutReqItemStatusRow,
  RawMmOutReqItemStatusRow,
} from './mm-out-req-item-status.util';

/**
 * ★ S-08 — 조회 본체 SP에는 요청별 실행 상한을 건다.
 * 전역 풀 상한(.env MSSQL_REQUEST_TIMEOUT)은 전 화면 공통값이라 요청별 방어선을
 * 대체하지 못하고, 사용자에게 사유도 알려주지 못한다.
 */
const SLOW_SP_WARN_MS = 3_000;

@Injectable()
export class MmOutReqItemStatusProcRepository extends MmOutReqItemStatusRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(MmOutReqItemStatusProcRepository.name);
  }

  private async execEnvelopeSp(
    spName: MmOutReqItemStatusWhitelistedSp,
    fields: Record<string, unknown>,
  ): Promise<{ result: sql.IProcedureResult<unknown>; elapsedMs: number }> {
    assertMmOutReqItemStatusSpWhitelisted(spName);
    const entry = MM_OUT_REQ_ITEM_STATUS_SP_WHITELIST[spName];
    if (!('serviceSeq' in entry)) {
      throw new Error(`Not an envelope SP: ${spName}`);
    }

    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), buildEnvelope(fields));
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, entry.serviceSeq);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, MM_OUT_REQ_ITEM_STATUS_PGM_SEQ);
    // ★ `_WEB` 사본 전용 — SQL이 직접 자른다(S-10). 앱이 아는 값과 SQL이 쓰는 값을
    //   맞춰야 `atCap` 판정이 성립하므로 기본값이 있어도 명시 전달한다.
    if (MM_OUT_REQ_ITEM_STATUS_SP_TOP_N !== null) {
      request.input('TopN', sql.Int, MM_OUT_REQ_ITEM_STATUS_SP_TOP_N);
    }

    const startedAt = Date.now();
    // ★ S-08 요청별 상한 — 초과 시 서버측 실행까지 cancel 한다.
    const result = await executeWithTimeout(
      request,
      spName,
      MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS,
    );
    const elapsedMs = Date.now() - startedAt;

    const payload = {
      event: 'pop-mm-out-req-item-status.sp',
      sp: spName,
      elapsedMs,
      timeoutMs: MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS,
      rows: (result.recordsets as unknown[][]).map((r) => r.length),
    };
    if (elapsedMs > SLOW_SP_WARN_MS) {
      this.logger.warn(payload, 'SP slow (>3s)');
    } else {
      this.logger.debug(payload, 'SP executed');
    }
    return { result, elapsedMs };
  }

  private async execCodeHelpSp(
    spName: MmOutReqItemStatusWhitelistedSp,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertMmOutReqItemStatusSpWhitelisted(spName);
    const entry = MM_OUT_REQ_ITEM_STATUS_SP_WHITELIST[spName];
    if (!('codeHelpSeq' in entry)) {
      throw new Error(`Not a codehelp SP: ${spName}`);
    }
    const request = this.mssql.request();
    request.input('WorkingTag', sql.NVarChar(1), 'Q');
    request.input('LanguageSeq', sql.Int, 1);
    request.input('CodeHelpSeq', sql.Int, entry.codeHelpSeq);
    request.input('DefQueryOption', sql.Int, 1);
    request.input('CodeHelpType', sql.TinyInt, 1);
    request.input('PageCount', sql.Int, 5000);
    request.input('CompanySeq', sql.Int, 1);
    request.input('Keyword', sql.NVarChar(50), '');
    request.input('Param1', sql.NVarChar(50), '');
    request.input('Param2', sql.NVarChar(50), '');
    request.input('Param3', sql.NVarChar(50), '');
    request.input('Param4', sql.NVarChar(50), '');
    return request.execute(spName);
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

  /**
   * 사전 COUNT — SP 실행 전에 적재 예정 행수를 센다.
   *
   * ★ 파라미터는 `fetchRows` 가 SP 에 넘기는 것과 **글자 그대로 같아야 한다.**
   *   한쪽만 가공하면(예: LIKE 이스케이프) 두 질의의 모집단이 달라져
   *   COUNT 가 과소해지고 게이트가 뚫린다. 그래서 여기서도 workOrderNo 를
   *   가공하지 않고 그대로 넘긴다 — fetchRows 와 동일.
   */
  async countRows(
    query: MmOutReqItemStatusQueryDto,
  ): Promise<MmOutReqItemStatusCountResult> {
    const request = this.mssql.request();
    request.input('ReqDate', sql.NVarChar(8), query.reqDate ?? '');
    request.input('ReqDateTo', sql.NVarChar(8), query.reqDateTo ?? '');
    request.input('FactUnit', sql.Int, query.factUnit ?? 0);
    request.input('WorkOrderNo', sql.NVarChar(20), query.workOrderNo ?? '');

    const startedAt = Date.now();
    const result = await executeWithTimeout<{ n: number }>(
      request,
      MM_OUT_REQ_ITEM_STATUS_COUNT_SQL,
      MM_OUT_REQ_ITEM_STATUS_COUNT_TIMEOUT_MS,
      { mode: 'query', label: 'mm-out-req-item-status.pre-count' },
    );
    const elapsedMs = Date.now() - startedAt;

    // 빈 결과를 0으로 읽으면 게이트가 열린다(fail-open). COUNT(*)는 항상 1행이다.
    const n = result.recordset?.[0]?.n;
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      throw new Error(
        '사전 COUNT가 행수를 돌려주지 않았습니다 (mm-out-req-item-status.pre-count)',
      );
    }

    this.logger.debug(
      {
        event: 'pop-mm-out-req-item-status.count',
        rows: n,
        elapsedMs,
        factUnit: query.factUnit,
      },
      'pre-count executed',
    );
    return { rows: n, elapsedMs };
  }

  async fetchRows(
    query: MmOutReqItemStatusQueryDto,
  ): Promise<MmOutReqItemStatusFetchResult> {
    const { result, elapsedMs } = await this.execEnvelopeSp(
      'EVDM_SPDMMOutReqItemListQuery_NewTestWorkOrd_WEB',
      {
        ReqDate: query.reqDate ?? '',
        ReqDateTo: query.reqDateTo ?? '',
        WorkOrderNo: query.workOrderNo ?? '',
        FactUnit: query.factUnit ?? 0,
      },
    );

    const raw = (result.recordset ?? []) as RawMmOutReqItemStatusRow[];
    return { rows: raw.map(mapMmOutReqItemStatusRow), elapsedMs };
  }
}

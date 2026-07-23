import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { escapeXml } from '../../../common/utils/xml.util';

/**
 * 서비스처리부품사용내역 조회 (PgmSeq 2003384).
 * 주 조회 SP `EVDM_SSIASCustProcItemListQuery` (Svc=2002863/Meth=1, ServiceType=131003 데이터 직결).
 * 2026-07-24 .206 소스 실측: #TSIASCustProcItemReq(임시테이블) 외 INSERT/UPDATE/DELETE 없음
 * (실테이블 쓰기 0건) — EXEC 직접 호출 안전 (레시피 STEP A/B-1).
 * @UserSeq는 SP 시그니처에만 존재하고 본문에서 미사용(WHERE 미참조) — 항상 0 고정.
 */
const SP_NAME = 'EVDM_SSIASCustProcItemListQuery';
const SVC_SERVICE_SEQ = 2002863;
const SVC_PGM_SEQ = 2003384;

@Injectable()
export class SvcPartsUsageRepository {
  constructor(private readonly mssql: MssqlService) {}

  async query(params: Record<string, string>): Promise<Record<string, unknown>[]> {
    const xml =
      `<ROOT><DataBlock1>` +
      `<BizUnit>${escapeXml(params.bizUnit ?? '')}</BizUnit>` +
      `<RecvNo>${escapeXml(params.recvNo ?? '')}</RecvNo>` +
      `<RecvDateFr>${escapeXml(params.recvDateFr ?? '')}</RecvDateFr>` +
      `<RecvDateTo>${escapeXml(params.recvDateTo ?? '')}</RecvDateTo>` +
      `<RecvDeptSeq>${escapeXml(params.recvDeptSeq ?? '')}</RecvDeptSeq>` +
      `<RecvEmpSeq>${escapeXml(params.recvEmpSeq ?? '')}</RecvEmpSeq>` +
      `<CustSeq>${escapeXml(params.custSeq ?? '')}</CustSeq>` +
      `<ASProcCd>${escapeXml(params.asProcCd ?? '')}</ASProcCd>` +
      `<ItemSeq>${escapeXml(params.itemSeq ?? '')}</ItemSeq>` +
      `<ItemNo>${escapeXml(params.itemNo ?? '')}</ItemNo>` +
      `<SMExpKind>${escapeXml(params.smExpKind ?? '')}</SMExpKind>` +
      `<LotNo>${escapeXml(params.lotNo ?? '')}</LotNo>` +
      `<SerialNo>${escapeXml(params.serialNo ?? '')}</SerialNo>` +
      `</DataBlock1></ROOT>`;

    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, SVC_SERVICE_SEQ);
    request.input('WorkingTag', sql.NVarChar(10), '');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, SVC_PGM_SEQ);

    const result = await request.execute(SP_NAME);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }
}

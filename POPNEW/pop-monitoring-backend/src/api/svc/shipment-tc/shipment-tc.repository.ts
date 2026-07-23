import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { escapeXml } from '../../../common/utils/xml.util';

/**
 * 제품출하내역TC (PgmSeq 2003324, FrmSLInvoiceItemInfoTC_evdm) 조회 리포지토리.
 *
 * 조회 SP `EVDM_SSLInvoiceItemInfoQuery2` 는 shipment(2002618) 화면과 완전히 동일하게
 * 바인딩된 SP다 (discovery: docs/superpowers/specs/_discovery/2026-07-23-svc-pgmseq.md §"2/3").
 * TC 변형은 그리드 컬럼/표시 차이로 추정되며 SP 계약(입력/출력)은 shipment와 동일하다.
 *
 * SP 부작용 검사(2026-07-24, .206 sys.sql_modules 소스 실측):
 * 실테이블 INSERT/UPDATE/DELETE 없음 — `#Tmp_InvoiceProg`/`#TCOMSourceTracking`/`#EVDM_TSIASAssure`
 * 전부 `#` 임시테이블. 최종 `SELECT DISTINCT ... FROM _TSLInvoice ...` 단일 조회. → B-1(EXEC) 안전.
 *
 * XML 필터 봉투는 SP 본문 `OPENXML(@docHandle, N'/ROOT/DataBlock1', @xmlFlags) WITH (...)` 31개
 * 필드 전체를 채운다(미사용 필드는 빈 값/0). @xmlFlags=2(element-centric), @ServiceSeq=2000155,
 * @WorkingTag=''는 SP 소스 말미 실사용 EXEC 예시(주석)를 그대로 따른 값이다.
 */
export interface ShipmentTcQueryParams {
  bizUnit?: string;
  invoiceDateFr?: string;
  invoiceDateTo?: string;
  invoiceNo?: string;
  custSeq?: string;
  custNo?: string;
  itemNo?: string;
  serialNo?: string;
  umOutKind?: string;
  isDelvCfm?: string;
  userSeq?: string;
}

const SHIPMENT_TC_PGM_SEQ = 2003324;
/** SP 소스 말미 실사용 예시(EXEC 주석)의 @ServiceSeq 값 — SP 본문에서는 실질 미사용이나 프로덕션 값 그대로 전달 */
const SHIPMENT_TC_SERVICE_SEQ = 2000155;

@Injectable()
export class SvcShipmentTcRepository {
  constructor(private readonly mssql: MssqlService) {}

  async query(
    params: Record<string, string>,
  ): Promise<Record<string, unknown>[]> {
    const xml =
      `<ROOT><DataBlock1>` +
      `<BizUnit>${escapeXml(params.bizUnit ?? '0')}</BizUnit>` +
      `<InvoiceDateFr>${escapeXml(params.invoiceDateFr ?? '')}</InvoiceDateFr>` +
      `<InvoiceDateTo>${escapeXml(params.invoiceDateTo ?? '')}</InvoiceDateTo>` +
      `<UMOutKind>${escapeXml(params.umOutKind ?? '0')}</UMOutKind>` +
      `<InvoiceNo>${escapeXml(params.invoiceNo ?? '')}</InvoiceNo>` +
      `<DeptSeq>0</DeptSeq>` +
      `<EmpSeq>0</EmpSeq>` +
      `<CustSeq>${escapeXml(params.custSeq ?? '0')}</CustSeq>` +
      `<CustNo>${escapeXml(params.custNo ?? '')}</CustNo>` +
      `<BillCustSeq>0</BillCustSeq>` +
      `<ItemSeq>0</ItemSeq>` +
      `<ItemNo>${escapeXml(params.itemNo ?? '')}</ItemNo>` +
      `<PJTName></PJTName>` +
      `<PJTNo></PJTNo>` +
      `<WBSName></WBSName>` +
      `<SMProgressType>0</SMProgressType>` +
      `<SourceTableSeq>0</SourceTableSeq>` +
      `<SourceNo></SourceNo>` +
      `<SourceRefNo></SourceRefNo>` +
      `<SMExpKind>0</SMExpKind>` +
      `<IsDelvCfm>${escapeXml(params.isDelvCfm ?? '0')}</IsDelvCfm>` +
      `<WHSeq>0</WHSeq>` +
      `<ItemClassName></ItemClassName>` +
      `<Owner></Owner>` +
      `<ItemType>0</ItemType>` +
      `<ContractNo></ContractNo>` +
      `<SerialNo>${escapeXml(params.serialNo ?? '')}</SerialNo>` +
      `<ExcavatorNo></ExcavatorNo>` +
      `<DVPlaceSeq>0</DVPlaceSeq>` +
      `<AssetSeq>0</AssetSeq>` +
      `<ExcavatorHogi></ExcavatorHogi>` +
      `</DataBlock1></ROOT>`;

    const userSeqNum = Number(params.userSeq ?? '0');

    const rs = await this.mssql
      .request()
      .input('xmlDocument', sql.NVarChar(sql.MAX), xml)
      .input('xmlFlags', sql.Int, 2)
      .input('ServiceSeq', sql.Int, SHIPMENT_TC_SERVICE_SEQ)
      .input('WorkingTag', sql.NVarChar(20), '')
      .input('CompanySeq', sql.Int, 1)
      .input('LanguageSeq', sql.Int, 1)
      .input('UserSeq', sql.Int, Number.isFinite(userSeqNum) ? userSeqNum : 0)
      .input('PgmSeq', sql.Int, SHIPMENT_TC_PGM_SEQ)
      .execute('EVDM_SSLInvoiceItemInfoQuery2');

    return rs.recordset as Record<string, unknown>[];
  }
}

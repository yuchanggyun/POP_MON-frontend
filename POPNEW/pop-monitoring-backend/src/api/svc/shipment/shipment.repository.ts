import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { escapeXml } from '../../../common/utils/xml.util';
import { ShipmentQueryDto } from './dto/request';

/**
 * 제품출하내역(PgmSeq 2002618) 조회 저장소.
 *
 * 원 SP `EVDM_SSLInvoiceItemInfoQuery2` 를 그대로 EXEC 한다 (recipe STEP B-1).
 * SP 본문 실측(2026-07-24, .206:14233/evdm sys.sql_modules) 결과 실테이블 쓰기 없음
 * (#Tmp_InvoiceProg / #TCOMSourceTracking / #EVDM_TSIASAssure 는 전부 세션 임시테이블) —
 * EXEC 경로가 안전하다.
 *
 * K-Studio 표준 8-파라미터 + OPENXML(/ROOT/DataBlock1) 봉투.
 * @ServiceSeq=2000155 / @PgmSeq=2002618 / @xmlFlags=2 는 SP 소스에 내장된 실행 예시
 * 주석(맨 끝 `--exec EVDM_SSLInvoiceItemInfoQuery2 ...`)에서 그대로 채용했다.
 */
@Injectable()
export class SvcShipmentRepository {
  constructor(private readonly mssql: MssqlService) {}

  private buildXml(q: ShipmentQueryDto): string {
    const fields: Record<string, string> = {
      BizUnit: String(q.bizUnit ?? 0),
      InvoiceDateFr: q.invoiceDateFr,
      InvoiceDateTo: q.invoiceDateTo,
      UMOutKind: String(q.umOutKind ?? 0),
      InvoiceNo: q.invoiceNo ?? '',
      DeptSeq: '0',
      EmpSeq: '0',
      CustSeq: '0',
      CustNo: q.custNo ?? '',
      BillCustSeq: '0',
      ItemSeq: '0',
      ItemNo: q.itemNo ?? '',
      PJTName: '',
      PJTNo: '',
      WBSName: '',
      SMProgressType: '0',
      SourceTableSeq: '0',
      SourceNo: '',
      SourceRefNo: '',
      SMExpKind: '0',
      IsDelvCfm: q.isDelvCfm ?? '0',
      WHSeq: '0',
      ItemClassName: q.lotNo ?? '',
      Owner: q.owner ?? '',
      ItemType: '0',
      ContractNo: q.contractNo ?? '',
      SerialNo: q.serialNo ?? '',
      ExcavatorNo: '',
      ExcavatorHogi: q.excavatorHogi ?? '',
      DVPlaceSeq: '0',
      AssetSeq: '0',
    };
    const inner = Object.entries(fields)
      .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
      .join('');
    return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
  }

  async query(q: ShipmentQueryDto): Promise<Record<string, unknown>[]> {
    const xml = this.buildXml(q);
    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, 2000155);
    request.input('WorkingTag', sql.NVarChar(20), '');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, 2002618);

    const result = await request.execute('EVDM_SSLInvoiceItemInfoQuery2');
    return (result.recordset ?? []) as Record<string, unknown>[];
  }
}

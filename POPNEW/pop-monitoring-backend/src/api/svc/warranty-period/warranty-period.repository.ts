import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { escapeXml } from '../../../common/utils/xml.util';

/**
 * 판매보증기간관리 조회 (PgmSeq 2002688, FrmSIASAssure_evdm).
 * SP evdm_SSIASAssureQuery — 실테이블 쓰기 없음(임시테이블 #EVDM_TSIASAssure INSERT만) →
 * B-1(EXEC) 경로. 근거: docs/superpowers/specs/_discovery/2026-07-23-svc-pgmseq.md §1.
 */
const SP_NAME = 'evdm_SSIASAssureQuery';
const PGM_SEQ = 2002688;
const COMPANY_SEQ = 1;

/** OPENXML(/ROOT/DataBlock1) WITH 절 필드 (SP 소스 실측) */
export interface WarrantyPeriodFilter {
  umInOutType?: string;
  inOutNo?: string;
  inOutDateFr?: string;
  inOutDateTo?: string;
  custSeq?: string;
  itemSeq?: string;
  itemNo?: string;
  lotNo?: string;
  serialNo?: string;
  assureDateFr?: string;
  assureDateTo?: string;
  bizUnit?: string;
}

/** SP 최종 SELECT * FROM #EVDM_TSIASAssure 컬럼 (23열, 완전 목록) */
export interface WarrantyPeriodRow {
  AssureSeq: number;
  InOutDate: string;
  InOutNo: string;
  SourceKeySeq: number;
  SourceKeySerl: string;
  UMInOutType: number;
  UMInOutTypeName: string;
  ItemSeq: number;
  ItemName: string;
  ItemNo: string;
  AssureDateFr: string;
  AssureDateTo: string;
  LotNo: string;
  SerialNo: string;
  Remark: string;
  CustSeq: number;
  CustName: string;
  LastUserSeq: number;
  LastDateTime: string;
  BuyerSellDate: string;
  BuyerCustName: string;
  BuyerCustSeq: number;
  BizUnit: number;
}

/** K-System 표준 조회 봉투: <ROOT><DataBlock1>…</DataBlock1></ROOT> */
function buildXml(f: WarrantyPeriodFilter): string {
  const fields: Record<string, unknown> = {
    UMInOutType: f.umInOutType ?? 0,
    InOutNo: f.inOutNo ?? '',
    InOutDateFr: f.inOutDateFr ?? '',
    InOutDateTo: f.inOutDateTo ?? '',
    CustSeq: f.custSeq ?? 0,
    ItemSeq: f.itemSeq ?? 0,
    ItemNo: f.itemNo ?? '',
    LotNo: f.lotNo ?? '',
    SerialNo: f.serialNo ?? '',
    AssureDateFr: f.assureDateFr ?? '',
    AssureDateTo: f.assureDateTo ?? '',
    BizUnit: f.bizUnit ?? 0,
  };
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}

@Injectable()
export class SvcWarrantyPeriodRepository {
  constructor(private readonly mssql: MssqlService) {}

  async query(params: WarrantyPeriodFilter): Promise<WarrantyPeriodRow[]> {
    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), buildXml(params));
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, 0);
    request.input('WorkingTag', sql.NVarChar(10), '');
    request.input('CompanySeq', sql.Int, COMPANY_SEQ);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, PGM_SEQ);
    const result = await request.execute(SP_NAME);
    return (result.recordset ?? []) as WarrantyPeriodRow[];
  }
}

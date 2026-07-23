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

/**
 * F4 — IsDelvCfm 정규화. .206 EVDM_SSLInvoiceItemInfoQuery2 소스 실측(2026-07-24) 결과
 * WHERE 절은 `(@IsDelvCfm = '0' OR (@IsDelvCfm = '1' AND A.IsDelvCfm = '0' OR A.IsDelvCfm = ''))`
 * — 진리표로 확정(.tmp 검증):
 *   @IsDelvCfm='0'        → 무조건 TRUE(전체, 필터 무효화)
 *   @IsDelvCfm='1'        → A.IsDelvCfm IN ('0','') 만(미확정만) — sibling shipment DTO 문서
 *                            ("'0'=전체(기본), '1'=미확정만")와 일치
 *   @IsDelvCfm='' 등 기타  → A.IsDelvCfm='' 인 행만(실측: _TSLInvoice.IsDelvCfm은 '0'/'1'만 존재,
 *                            공백 0건) → 사실상 0건(죽은 값 — "전체"를 의도해도 0건 반환되는 함정)
 * 즉 이 SP는 EXEC 대상 컴파일드 SP라 WHERE절 자체를 생략할 수 없다 — "필터 생략(전체)"의 유일한
 * 실현 방법은 '0'을 명시적으로 보내는 것. '1'(미확정 전용)일 때만 그대로 전달하고 그 외(미지정/
 * 빈문자열/알수없는 값)는 전부 '0'으로 정규화해 "전체"가 항상 실제 전체가 되도록 한다.
 */
function normalizeIsDelvCfm(v: string | undefined): '0' | '1' {
  return v === '1' ? '1' : '0';
}

function ymdCompact(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/** 무필터 전체스캔 방지: 최근 90일(오늘 기준) YYYYMMDD 범위 (process-cost-inquiry normalizeQuery 패턴). */
function recentDays90(): { fr: string; to: string } {
  const to = new Date();
  const fr = new Date(to.getTime() - 90 * 86400000);
  return { fr: ymdCompact(fr), to: ymdCompact(to) };
}

@Injectable()
export class SvcShipmentTcRepository {
  constructor(private readonly mssql: MssqlService) {}

  async query(
    params: Record<string, string>,
  ): Promise<Record<string, unknown>[]> {
    // 안전장치: 원 SP는 InvoiceDateFr가 공백이면 하한 제약이 없다(To만 '' → 99991231로 보정).
    // 검색조건(사업부문/거래명세서번호/거래처/품번/호기/출고구분/거래명세서일자)이 전혀 없으면
    // InvoiceDate를 최근 90일로 강제해 대량행 조회를 방지한다.
    const hasFilter = Boolean(
      (params.bizUnit && params.bizUnit !== '0') ||
        params.invoiceNo ||
        (params.custSeq && params.custSeq !== '0') ||
        params.custNo ||
        params.itemNo ||
        params.serialNo ||
        (params.umOutKind && params.umOutKind !== '0') ||
        params.invoiceDateFr ||
        params.invoiceDateTo,
    );
    const dateFallback = hasFilter ? { fr: '', to: '' } : recentDays90();

    const xml =
      `<ROOT><DataBlock1>` +
      `<BizUnit>${escapeXml(params.bizUnit ?? '0')}</BizUnit>` +
      `<InvoiceDateFr>${escapeXml(params.invoiceDateFr || dateFallback.fr)}</InvoiceDateFr>` +
      `<InvoiceDateTo>${escapeXml(params.invoiceDateTo || dateFallback.to)}</InvoiceDateTo>` +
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
      `<IsDelvCfm>${escapeXml(normalizeIsDelvCfm(params.isDelvCfm))}</IsDelvCfm>` +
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

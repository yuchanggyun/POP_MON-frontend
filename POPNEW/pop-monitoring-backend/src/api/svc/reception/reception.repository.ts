import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { escapeXml } from '../../../common/utils/xml.util';

/**
 * 서비스접수 (PgmSeq 2000040, FrmSIASCustRecv_evdm) 마스터+시트 조회 리포지토리.
 *
 * SP 부작용 검사(2026-07-24, .206 sys.sql_modules 소스 실측):
 * `evdm_SSIASCustRecvQuery` / `evdm_SSIASCustRecvItemQuery` 둘 다 실테이블
 * INSERT/UPDATE/DELETE 없음 — 순수 `SELECT`(임시테이블조차 없음) → B-1(EXEC) 안전.
 *
 * ⚠ `evdm_SSIASCustRecvQuery`는 OPENXML DataBlock1에서 RecvNo/RecvDate/ReqName 등
 * 다수 필드를 파싱하지만 최종 SELECT의 WHERE절은 `A.RecvSeq = @RecvSeq` 단 하나만
 * 사용한다(그 외 파싱값은 죽은 필터). SP 주석 "거래처AS접수조회에서 Jump할때"와 일치 —
 * 이 SP는 목록화면(reception-inquiry)에서 RecvSeq로 점프해 상세를 보는 단건 조회 전용이다.
 * `evdm_SSIASCustRecvItemQuery`도 OPENXML DataBlock2 = RecvSeq 단일 필드.
 */
const COMPANY_SEQ = 1;
const RECEPTION_PGM_SEQ = 2000040;
/** SP 소스에 없어 discovery(Svc=2000060) 실측값 그대로 전달 — SP 본문 미사용이나 계약 관행 유지 */
const RECEPTION_SERVICE_SEQ = 2000060;
const MASTER_SP = 'evdm_SSIASCustRecvQuery';
const ITEM_SP = 'evdm_SSIASCustRecvItemQuery';
/**
 * R5 추가 조회 2종 — 운영 소스 실측(측정: ERP-DB-MAIN / EVDM·EVDMCommon · 2026-08-05 13:44 ·
 * READ-ONLY, core.prod_readonly):
 * - `evdm_SSIASCustRecvItemSalesQuery`(판매이력 탭, 화면 스텝 Svc=2000060/M=6):
 *   OPENXML DataBlock3 {CustSeq, SerialNo, LotNo, BizUnit}. 순수 SELECT(_TSLInvoice ⋈ Item),
 *   실테이블 쓰기 0, 중첩 EXEC 없음(sp_xml_preparedocument 뿐).
 *   ⚠ WHERE 가 `SerialNo LIKE @SerialNo AND LotNo LIKE @LotNo AND BizUnit = @BizUnit` —
 *   와일드카드를 붙이지 않은 원문 LIKE 라 빈 문자열은 "빈 값 행만" 매치된다. 원화면과 동일하게
 *   마스터의 실값을 그대로 전달한다(백엔드에서 % 주입 금지 — 원 계약 보존).
 * - `EVDM_SSIASCustRecvInOutReqQuery`(출고요청부품 탭, 화면 스텝 Svc=2000300/M=1):
 *   OPENXML DataBlock4 {RecvSeq}. 순수 SELECT(_TLGInOutReq/_TSLDVReq 역조인), 쓰기 0.
 *   ⚠ 이 탭은 **조회 전용**이다 — 원화면(2000040) 138005 스텝 전수에서 이 그리드의 저장
 *   SP 바인딩이 존재하지 않음(실측). 편집그리드 저장 배선 대상이 아님.
 */
const SALES_HISTORY_SP = 'evdm_SSIASCustRecvItemSalesQuery';
const SALES_HISTORY_SERVICE_SEQ = 2000060;
const INOUT_REQ_SP = 'EVDM_SSIASCustRecvInOutReqQuery';
const INOUT_REQ_SERVICE_SEQ = 2000300;

@Injectable()
export class SvcReceptionRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 마스터 단건 조회 — OPENXML DataBlock1(RecvSeq) */
  async queryMaster(recvSeq: number): Promise<Record<string, unknown>[]> {
    const xml = `<ROOT><DataBlock1><RecvSeq>${escapeXml(recvSeq)}</RecvSeq></DataBlock1></ROOT>`;
    const result = await this.mssql
      .request()
      .input('xmlDocument', sql.NVarChar(sql.MAX), xml)
      .input('xmlFlags', sql.Int, 2)
      .input('ServiceSeq', sql.Int, RECEPTION_SERVICE_SEQ)
      .input('WorkingTag', sql.NVarChar(10), '')
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('LanguageSeq', sql.Int, 1)
      .input('UserSeq', sql.Int, 0)
      .input('PgmSeq', sql.Int, RECEPTION_PGM_SEQ)
      .execute(MASTER_SP);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }

  /** 판매이력 탭 조회 — OPENXML DataBlock3(CustSeq/SerialNo/LotNo/BizUnit). 상수 주석 참조. */
  async querySalesHistory(params: {
    custSeq: number;
    serialNo: string;
    lotNo: string;
    bizUnit: number;
  }): Promise<Record<string, unknown>[]> {
    const xml =
      `<ROOT><DataBlock3>` +
      `<CustSeq>${escapeXml(params.custSeq)}</CustSeq>` +
      `<SerialNo>${escapeXml(params.serialNo)}</SerialNo>` +
      `<LotNo>${escapeXml(params.lotNo)}</LotNo>` +
      `<BizUnit>${escapeXml(params.bizUnit)}</BizUnit>` +
      `</DataBlock3></ROOT>`;
    const result = await this.mssql
      .request()
      .input('xmlDocument', sql.NVarChar(sql.MAX), xml)
      .input('xmlFlags', sql.Int, 2)
      .input('ServiceSeq', sql.Int, SALES_HISTORY_SERVICE_SEQ)
      .input('WorkingTag', sql.NVarChar(10), '')
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('LanguageSeq', sql.Int, 1)
      .input('UserSeq', sql.Int, 0)
      .input('PgmSeq', sql.Int, RECEPTION_PGM_SEQ)
      .execute(SALES_HISTORY_SP);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }

  /** 출고요청부품 탭 조회(조회 전용) — OPENXML DataBlock4(RecvSeq). 상수 주석 참조. */
  async queryInOutReq(recvSeq: number): Promise<Record<string, unknown>[]> {
    const xml = `<ROOT><DataBlock4><RecvSeq>${escapeXml(recvSeq)}</RecvSeq></DataBlock4></ROOT>`;
    const result = await this.mssql
      .request()
      .input('xmlDocument', sql.NVarChar(sql.MAX), xml)
      .input('xmlFlags', sql.Int, 2)
      .input('ServiceSeq', sql.Int, INOUT_REQ_SERVICE_SEQ)
      .input('WorkingTag', sql.NVarChar(10), '')
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('LanguageSeq', sql.Int, 1)
      .input('UserSeq', sql.Int, 0)
      .input('PgmSeq', sql.Int, RECEPTION_PGM_SEQ)
      .execute(INOUT_REQ_SP);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }

  /** 시트(부가정보) 조회 — OPENXML DataBlock2(RecvSeq) */
  async queryItems(recvSeq: number): Promise<Record<string, unknown>[]> {
    const xml = `<ROOT><DataBlock2><RecvSeq>${escapeXml(recvSeq)}</RecvSeq></DataBlock2></ROOT>`;
    const result = await this.mssql
      .request()
      .input('xmlDocument', sql.NVarChar(sql.MAX), xml)
      .input('xmlFlags', sql.Int, 2)
      .input('ServiceSeq', sql.Int, RECEPTION_SERVICE_SEQ)
      .input('WorkingTag', sql.NVarChar(10), '')
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('LanguageSeq', sql.Int, 1)
      .input('UserSeq', sql.Int, 0)
      .input('PgmSeq', sql.Int, RECEPTION_PGM_SEQ)
      .execute(ITEM_SP);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }
}

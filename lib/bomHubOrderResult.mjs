// frontend/lib/bomHubOrderResult.mjs
// 수주실적조회(클램프, 화면 2003686) 단일 그리드 도메인 쿼리 — 서버 전용 (mssql 의존).
// 원본: FrmPDGroupStructureOrderInfoResult_AT_evdm. 주 SP: EVDM_SPDSpecOrderInfoResult_AT (svc 2002728, DataBlock3).
// READ-ONLY 확정 근거: docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md §수주실적조회
//   (전이폐포 4종 실테이블 write 0 + 라이브 delta-0 멱등 3회, lib/__smoke__/bomHubQueryOrderResult.probe.mjs).
//
// ⚠ 실측 산출물 형태 (Phase4 Task4.1 STEP0, lib/__smoke__/bomHubOrderResult.live.mjs로 재현):
//   SP는 SELECT 3개를 순서대로 반환하는 진짜 피벗(가로 크로스탭)이다 — execQuerySp(첫 recordset만 반환)로는
//   못 읽는다. execQuerySpAllRecordsets로 전체를 받아 이 모듈에서 클라 표시용 평탄 행으로 조립한다.
//     recordsets[0] #DynamicColunmSet — 열 정의: ColIDX, Title(yyyy-mm), TitleSeq, Title2(구분명), TitleSeq2
//       (FDate 기준 -3개월~+3개월 × 4구분[영업예량/생산계획수량/외주입고수량/판매수량] = 최대 28열)
//     recordsets[1] #DynamicFixDataSet — 행 정의: RowIDX, ModelSeq, ModelName, StockQty(현재고)
//     recordsets[2] #DynamicDataSet    — 값(희소): RowIDX, ColIDX, Qty (정의 안 된 교차점은 값 없음=공란)
//   FDate는 'yyyymmdd' 8자리가 아니면(빈 문자열 등) SP 내부에서 yyyymm 6자리로 축약돼 열 정의가 깨진다
//   (Title/TitleSeq=null 확인) — 호출측은 항상 8자리 날짜를 넘긴다(§UI에서 강제).
import { execQuerySpAllRecordsets } from './ksXml.mjs';

/**
 * @param {import('mssql').ConnectionPool} pool
 * @param {{ bizUnit: number, specSeq: number, fDate: string }} params fDate는 'yyyymmdd' 8자리 문자열.
 * @returns {Promise<{ columns: Array<{key:string,label:string,titleSeq:string,titleSeq2:string}>, rows: any[] }>}
 */
export async function queryOrderResult(pool, { bizUnit, specSeq, fDate }) {
  const recordsets = await execQuerySpAllRecordsets(pool, 'EVDM_SPDSpecOrderInfoResult_AT', {
    BizUnit: bizUnit,
    SpecSeq: specSeq,
    ModelSeq: 0, // 봉투에 존재하나 SP 미소비 (discovery doc §수주실적조회 확정)
    FDate: fDate,
  });
  const colDefs = recordsets[0] ?? [];
  const rowDefs = recordsets[1] ?? [];
  const values = recordsets[2] ?? [];

  const columns = colDefs.map((c) => ({
    key: `col_${c.ColIDX}`,
    label: `${c.Title ?? ''} ${c.Title2 ?? ''}`.trim(),
    titleSeq: c.TitleSeq,
    titleSeq2: c.TitleSeq2,
  }));

  // RowIDX → 값 맵 (ColIDX→Qty), 희소 매핑을 조립 단계에서 평탄화
  const byRow = new Map();
  for (const v of values) {
    if (!byRow.has(v.RowIDX)) byRow.set(v.RowIDX, new Map());
    byRow.get(v.RowIDX).set(v.ColIDX, v.Qty);
  }

  const rows = rowDefs.map((r) => {
    const rowValues = byRow.get(r.RowIDX);
    const flat = { ModelSeq: r.ModelSeq, ModelName: r.ModelName, StockQty: r.StockQty };
    for (const col of columns) {
      const colIdx = Number(col.key.slice(4));
      flat[col.key] = rowValues?.get(colIdx) ?? null;
    }
    return flat;
  });

  return { columns, rows };
}

// frontend/lib/mrp.mjs
// BOMHub MRP 조회 함수 모음. READ-ONLY — 쓰기는 ksXmlWrite.mjs 소관.
// SP 계약·콤보 쿼리는 전부 2026-07-07 실측 (docs/erp-mrp-web/probes/agent1·3·5).
import { sql } from './db.mjs';
import { execQuerySp, execQuerySpArray } from './ksXml.mjs';
import { SS3_OUT_ORDINALS, trimFlag } from './mrpCodes.mjs';

/** MRP 마스터(SS1) — BizUnit/SpecSeq 필수 등호(0이면 0행, agent1 §1) */
export async function queryMrpList(pool, f) {
  const rows = await execQuerySp(pool, 'EVDM_SPDBomHubMRPQuery', {
    BizUnit: f.bizUnit, SpecSeq: f.specSeq,
    OrderSeq: f.orderSeq || 0, Monthly: f.monthly || '',
    CreateUser: f.createUser || 0,
    FromDate: f.fromDate || '', ToDate: f.toDate || '',
    SerchFlag: f.serchFlag || 0,
  });
  // IsCon nchar(2) 트레일링 스페이스, IsCfm NULL 정규화
  return rows.map((r) => ({ ...r, IsCon: trimFlag(r.IsCon), IsCfm: trimFlag(r.IsCfm) }));
}

/** 자재집계(SS3) — 동명 PoQty 2컬럼 → 서수 매핑 (agent1 §2). 내부 _SLGGetInOutStock 포함, 4종 중 최중량 */
export async function queryItems(pool, orderSeq) {
  const { columns, rows } = await execQuerySpArray(pool, 'EVDM_SPDBomHubMRPItemQuery', { OrderSeq: orderSeq });
  if (columns.length !== SS3_OUT_ORDINALS.length) {
    throw new Error(`ItemQuery 컬럼 수 변동: ${columns.length} (기대 ${SS3_OUT_ORDINALS.length}) — SP 개정 여부 확인 필요`);
  }
  return rows.map((arr) => {
    const o = {};
    SS3_OUT_ORDINALS.forEach((k, i) => { o[k] = arr[i]; });
    o.IsCfm = trimFlag(o.IsCfm);
    o.IsQty = trimFlag(o.IsQty);
    return o;
  });
}

/** 구매계획일자별(SS4) */
export async function queryPoDates(pool, orderSeq, orderSerl) {
  return execQuerySp(pool, 'EVDM_SPDBomHubMRPItemPODateQuery', { OrderSeq: orderSeq, OrderSerl: orderSerl });
}

/** 자재집계 상세(SS5) */
export async function queryItemDetails(pool, orderSeq, orderSerl) {
  return execQuerySp(pool, 'EVDM_SPDBomHubMRPItemDetailQuery', { OrderSeq: orderSeq, OrderSerl: orderSerl });
}

/** 리비전재고 팝업 — 대문자 리비전 접미어 절삭은 SP가 수행 (agent3 §6) */
export async function queryRevStock(pool, itemNo) {
  return execQuerySp(pool, 'EVDM_SDAItemRevStkQtyQuery', { ItemNo: itemNo });
}

/** 창고재고 팝업 — 창고별 당일 실재고 */
export async function queryWhStock(pool, bizUnit, itemNo) {
  return execQuerySp(pool, 'EVDM_SDAItemWHStkQtyQuery', { BizUnit: bizUnit, ItemNo: itemNo });
}

/** 사업부문 콤보 — _SCACodeHelpBizUnit 로직 재현 (agent5 §2, 실측 15행) */
export async function queryBizUnits(pool) {
  const r = await pool.request().query(`
    SELECT A.BizUnit, A.BizUnitName
      FROM _TDABizUnit A WITH (NOLOCK)
      JOIN _TDAAccUnit B WITH (NOLOCK) ON A.CompanySeq = B.CompanySeq AND A.AccUnit = B.AccUnit
     WHERE A.CompanySeq = 1 AND A.IsUse = '1'
     ORDER BY A.BizUnit`);
  return r.recordset;
}

/** 사양구조 콤보 — BizUnit 종속 (agent5 §3, CPT=4행/특장=2행/ATT=1행) */
export async function querySpecs(pool, bizUnit) {
  const req = pool.request();
  req.input('bizUnit', sql.Int, bizUnit);
  const r = await req.query(`
    SELECT A.BizUnit, A.SpecSeq, C.MinorName AS SpecName
      FROM Evdm_TPDSpecM A WITH (NOLOCK)
      JOIN _TDAUMinor C WITH (NOLOCK) ON A.CompanySeq = C.CompanySeq AND A.SpecSeq = C.MinorSeq
     WHERE A.CompanySeq = 1 AND (@bizUnit = 0 OR A.BizUnit = @bizUnit)
     ORDER BY C.MinorName`);
  return r.recordset;
}

/**
 * 사용자 검색 (생성자 필터 + 쓰기 담당자 공용, 재직자만 — agent5 §5).
 * _TDAEmpRetire가 Common DB 소속일 수 있어 3-part 프리픽스 지원:
 * .env.local에 DB_COMMON_DB=<CommonDB명> 설정 시 [DB].dbo. 프리픽스 사용 (스모크에서 판별).
 */
const COMMON_DB = /^[A-Za-z0-9_]+$/.test(process.env.DB_COMMON_DB ?? '') ? process.env.DB_COMMON_DB : '';
const P = COMMON_DB ? `[${COMMON_DB}].dbo.` : 'dbo.';

export async function searchUsers(pool, keyword) {
  const req = pool.request();
  req.input('kw', sql.NVarChar(50), `%${keyword}%`);
  const r = await req.query(`
    SELECT TOP 20 A.UserSeq, A.UserId, A.UserName
      FROM ${P}_TCAUser A WITH (NOLOCK)
      LEFT JOIN ${P}_TDAEmpRetire R WITH (NOLOCK) ON R.CompanySeq = A.CompanySeq AND R.EmpSeq = A.EmpSeq
     WHERE A.CompanySeq = 1
       AND (A.UserName LIKE @kw OR A.UserId LIKE @kw)
       AND ISNULL(R.RetireDate, '99991231') >= CONVERT(CHAR(8), GETDATE(), 112)
     ORDER BY A.UserName`);
  return r.recordset;
}

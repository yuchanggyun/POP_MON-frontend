/**
 * frontend/lib/__smoke__/availStock.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/availStock.probe.mjs
 * 목적: queryAvailStock의 _TLGWHStock 집계가 FunctionWHSeq(매출대기785/입고대기790 등)를
 *       구분하지 않는 편차 조사 — ERP 정본 계약 실측 확정 (READ-ONLY, .206, SELECT만).
 *
 * 결론(확정, 2026-07-28): 785/790은 `_TDAWH.WHSeq`가 아니라 `_TDAWHSub.WHSeq`(WHSeq=782 부품배관창고의
 * 기능창고) — 785=매출대기창고(SMWHKind=8002009), 790=입고대기창고(SMWHKind=8002019). ERP 정본
 * (`_SLGGetInOutStock` @QryType='S'=1007실재고)은 `_TDASMinorValue(MajorSeq=8002,Serl=1007,
 * ValueText='1')` 화이트리스트에 있는 SMWHKind의 기능창고만 포함한다 — 785/790은 둘 다 '0'이라 제외,
 * 반면 783(불량)/788(제품용기)/791(매입대기)은 '1'이라 포함된다("기능창고는 전부 제외"가 아니다).
 * 이 패턴은 782 전용이 아니라 전사 공통(1291/1324 등 다른 창고도 동일 10종 기능창고 구조) — 그래서
 * 수정은 WHSeq/FunctionWHSeq 리터럴이 아니라 SMWHKind 화이트리스트로 구현했다(§11 근거).
 * 선행 조사가 `_TDASMinorValue WHERE MinorSeq IN (785,790,782,0)`으로 빈 결과를 얻은 것은 범주
 * 오류였다 — 785/790/782는 MinorSeq(SMWHKind 코드, 8002xxx 패턴)가 아니라 WHSeq/FunctionWHSeq 값.
 */
import { getPool, sql } from '../db.mjs';

const pool = await getPool();

function line(t) { console.log('\n=== ' + t + ' ==='); }

// ① _TLGWHStock 컬럼 구조 — FunctionWHSeq 존재 여부
line('1. _TLGWHStock columns');
{
  const r = await pool.request().query(`
    SELECT name, TYPE_NAME(user_type_id) AS type, is_nullable
      FROM sys.columns WHERE object_id = OBJECT_ID('_TLGWHStock')
     ORDER BY column_id`);
  console.table(r.recordset);
}

// ② _TDAWH 782/785/790 실제 행 (WHName, SMWHKind, BizUnit, FactUnit)
line('2. _TDAWH WHSeq IN (782,785,790)');
{
  const r = await pool.request().query(`
    SELECT WHSeq, WHName, SMWHKind, BizUnit, FactUnit, CompanySeq
      FROM _TDAWH WITH (NOLOCK)
     WHERE WHSeq IN (782,785,790)`);
  console.table(r.recordset);
}

// ③ _TDAWHSub 782/785/790 — Sub(기능) 창고인지 확인 (UpWHSeq, SMWHKind)
line('3b. _TDAWHSub columns');
{
  const r = await pool.request().query(`
    SELECT name, TYPE_NAME(user_type_id) AS type, is_nullable
      FROM sys.columns WHERE object_id = OBJECT_ID('_TDAWHSub')
     ORDER BY column_id`);
  console.table(r.recordset);
}
line('3. _TDAWHSub WHSeq IN (782,785,790) or UpWHSeq IN (782,785,790)');
{
  const r = await pool.request().query(`
    SELECT * FROM _TDAWHSub WITH (NOLOCK)
     WHERE WHSeq IN (782,785,790) OR UpWHSeq IN (782,785,790)`);
  console.table(r.recordset);
}

// ④ _TDASMinorValue MajorSeq=8002 전체 (SMWHKind 분류 + Serl 플래그 의미) — 785/790/782의 SMWHKind가 나오면 대조
line('4. _TDASMinorValue MajorSeq=8002 (SMWHKind attrs) all rows');
{
  const r = await pool.request().query(`
    SELECT MinorSeq, Serl, ValueSeq, ValueText
      FROM _TDASMinorValue WITH (NOLOCK)
     WHERE MajorSeq = 8002
     ORDER BY MinorSeq, Serl`);
  console.table(r.recordset);
}

// ⑤ _TDASMinor 8002 그룹 명칭 (SMWHKind 코드 자체의 한글명)
line('5. _TDASMinor MajorSeq=8002 names');
{
  const r = await pool.request().query(`
    SELECT MinorSeq, MinorName, MinorSort
      FROM _TDASMinor WITH (NOLOCK)
     WHERE MajorSeq = 8002
     ORDER BY MinorSort`);
  console.table(r.recordset);
}

// ⑥ 백로그 population의 실제 WHSeq 집합에서, 785/790 관련 FunctionWHSeq가 _TLGWHStock에 실재하는지
line('6. _TLGWHStock distinct WHSeq present for company=1, with any FunctionWHSeq col value distribution (if col exists)');
{
  try {
    const r = await pool.request().query(`
      SELECT TOP 30 WHSeq, FunctionWHSeq, COUNT(*) AS Cnt
        FROM _TLGWHStock WITH (NOLOCK)
       WHERE CompanySeq = 1
       GROUP BY WHSeq, FunctionWHSeq
       ORDER BY WHSeq, FunctionWHSeq`);
    console.table(r.recordset);
  } catch (e) {
    console.log('FunctionWHSeq column probably absent on _TLGWHStock:', e.message);
  }
}

// ⑦ 백로그 대상 WHSeq(782 등) 관점: 785/790이 782의 sub(FunctionWHSeq)인지 아니면 독립 WHSeq인지
line('7. Are 785/790 independent _TDAWH rows with own stock in _TLGWHStock (as top-level WHSeq)?');
{
  const r = await pool.request().query(`
    SELECT WHSeq, COUNT(*) AS Rows, SUM(STDPrevQty+STDInQty-STDOutQty) AS NetQty
      FROM _TLGWHStock WITH (NOLOCK)
     WHERE CompanySeq = 1 AND WHSeq IN (782,785,790)
     GROUP BY WHSeq`);
  console.table(r.recordset);
}

// ⑧ SMWHKind 속성값(Serl 1001/1006/1007/1008/1011) — 785(8002009)/790(8002019) 등 10종, CompanySeq=1 한정
line('8. SMWHKind attrs (Serl 1001/1006/1007/1008/1011), CompanySeq=1 only, DISTINCT');
{
  const r = await pool.request().query(`
    SELECT DISTINCT MinorSeq, Serl, ValueSeq, ValueText
      FROM _TDASMinorValue WITH (NOLOCK)
     WHERE MajorSeq = 8002 AND CompanySeq = 1
       AND MinorSeq IN (8002001,8002005,8002008,8002009,8002010,8002016,8002017,8002018,8002019,8002020,8002025)
       AND Serl IN (1001,1006,1007,1008,1011)
     ORDER BY MinorSeq, Serl`);
  console.table(r.recordset);
}

// ⑨ _TDASMinor 그룹8002 이름 (SMWHKind 한글명)
line('9. _TDASMinor group 8002 names for these 10 kinds');
{
  const cols = await pool.request().query(`
    SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('_TDASMinor') ORDER BY column_id`);
  console.log('cols:', cols.recordset.map(x=>x.name).join(', '));
  const r = await pool.request().query(`
    SELECT * FROM _TDASMinor WITH (NOLOCK)
     WHERE MajorSeq = 8002
       AND MinorSeq IN (8002001,8002005,8002008,8002009,8002010,8002016,8002017,8002018,8002019,8002020,8002025)
     ORDER BY MinorSeq`);
  console.table(r.recordset);
}

// ⑩ WHSeq=782 FunctionWHSeq별 순증 실측 — 785(+)/790(-)가 실제로 유의미한 크기임을 확인
line('10. WHSeq=782 FunctionWHSeq breakdown (current fiscal year)');
{
  const r = await pool.request().query(`
    SELECT FunctionWHSeq, COUNT(*) AS Rows, SUM(STDPrevQty+STDInQty-STDOutQty) AS NetQty
      FROM _TLGWHStock WITH (NOLOCK)
     WHERE CompanySeq = 1 AND WHSeq = 782 AND StkYM BETWEEN '202601' AND '202607'
     GROUP BY FunctionWHSeq
     ORDER BY FunctionWHSeq`);
  console.table(r.recordset);
}

// ⑪ 일반화 확인 — 다른 실 창고(1291/1324)도 동일한 10종 기능창고 패턴을 갖는지
//    (785/790이 782 전용 리터럴이 아니라 SMWHKind 기반 전사 공통 패턴임을 확인 — 하드코딩 금지 근거)
line('11. _TDAWHSub pattern for other real warehouses (1291, 1324) — confirms company-wide pattern, not 782-only literal');
{
  const r = await pool.request().query(`
    SELECT UpWHSeq, WHSeq AS FunctionWHSeq, SMWHKind, WHName
      FROM _TDAWHSub WITH (NOLOCK)
     WHERE UpWHSeq IN (1291, 1324)
     ORDER BY UpWHSeq, WHSeq`);
  console.table(r.recordset);
}

await pool.close();

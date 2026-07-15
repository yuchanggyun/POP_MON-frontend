// 외주(FU4) 생산실적 완료 배치조회: (ProdPlanNo, ProcSeq)에 IsWorkOrderEnd='1' 있으면 완료.
// 엔진 SQL_PLAN_PROC 조인 재사용. SELECT-only·파라미터화·compat100.
const SQL_COMPLETED = `
;WITH roots AS (
  SELECT P.CompanySeq, P.ProdPlanSeq AS rootSeq, P.ProdPlanNo
  FROM _TPDMPSDailyProdPlan P WITH(NOLOCK)
  WHERE P.CompanySeq=@c AND P.SMSource=6054001
),
wo AS (
  SELECT r.ProdPlanNo, WO.ProcSeq, WO.WorkOrderSeq, WO.WorkOrderSerl
  FROM roots r
  JOIN _TPDDailyProdPlanSemiPlan L WITH(NOLOCK) ON L.CompanySeq=r.CompanySeq AND L.ProdPlanSeq=r.rootSeq
  JOIN _TPDSFCWorkOrder WO WITH(NOLOCK) ON WO.CompanySeq=r.CompanySeq AND WO.ProdPlanSeq=L.SemiProdPlanSeq
       AND WO.FactUnit=4 AND WO.ProcSeq IN (256,257,266)
  UNION ALL
  SELECT r.ProdPlanNo, WO.ProcSeq, WO.WorkOrderSeq, WO.WorkOrderSerl
  FROM roots r
  JOIN _TPDSFCWorkOrder WO WITH(NOLOCK) ON WO.CompanySeq=r.CompanySeq AND WO.ProdPlanSeq=r.rootSeq
       AND WO.FactUnit=4 AND WO.ProcSeq=258
  UNION ALL
  SELECT r.ProdPlanNo, WO.ProcSeq, WO.WorkOrderSeq, WO.WorkOrderSerl
  FROM roots r
  JOIN _TPDSFCWorkOrder WO WITH(NOLOCK) ON WO.CompanySeq=r.CompanySeq AND WO.ProdPlanSeq=r.rootSeq
       AND WO.FactUnit=4 AND WO.ProcSeq IN (256,257,266)
  WHERE NOT EXISTS (SELECT 1 FROM _TPDDailyProdPlanSemiPlan L2 WITH(NOLOCK)
                    WHERE L2.CompanySeq=r.CompanySeq AND L2.ProdPlanSeq=r.rootSeq)
),
ended AS (
  SELECT R.CompanySeq, R.WorkOrderSeq, R.WorkOrderSerl,
         MAX(CASE WHEN G.IsWorkOrderEnd='1' THEN 1 ELSE 0 END) AS ended
  FROM _TPDSFCGoodIn G WITH(NOLOCK)
  JOIN _TPDSFCWorkReport R WITH(NOLOCK) ON R.CompanySeq=G.CompanySeq AND R.WorkReportSeq=G.WorkReportSeq
  WHERE G.CompanySeq=@c
  GROUP BY R.CompanySeq, R.WorkOrderSeq, R.WorkOrderSerl
)
SELECT DISTINCT wo.ProdPlanNo, wo.ProcSeq
FROM wo JOIN ended e ON e.CompanySeq=@c AND e.WorkOrderSeq=wo.WorkOrderSeq
                     AND e.WorkOrderSerl=wo.WorkOrderSerl AND e.ended=1`;

export async function getCompletedPlanProcs(pool, companySeq = 1) {
  const r = await pool.request().input('c', Number(companySeq)).query(SQL_COMPLETED);
  const set = new Set();
  for (const row of r.recordset || []) {
    const plan = String(row.ProdPlanNo);
    const proc = Number(row.ProcSeq);
    if (proc === 266) { set.add(`${plan}|256`); set.add(`${plan}|257`); }
    else set.add(`${plan}|${proc}`);
  }
  return set;
}

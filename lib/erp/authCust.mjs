// 협력사 판정 2단계 (스펙 §4 2026-07-22 교정):
// ① _TCAUser.CustSeq ≠ 0 (직결형) ② EmpSeq → _TDAEmpOutContract(UMEmpType=3059006) → CustSeq (외주계약형 803계정, 전원 1건 실측)
export function resolveEffectiveCustSeq(baseCustSeq, contractCustSeqs) {
  const base = Number(baseCustSeq) || 0;
  if (base !== 0) return base;
  const valid = (contractCustSeqs ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return valid.length ? Math.min(...valid) : 0;
}

export async function fetchContractCustSeqs(pool, companySeq, empSeq) {
  if (!Number.isInteger(Number(empSeq)) || Number(empSeq) <= 0) return [];
  const rs = await pool.request()
    .input('c', Number(companySeq)).input('e', Number(empSeq))
    .query(`SELECT DISTINCT CustSeq FROM _TDAEmpOutContract WITH (NOLOCK)
             WHERE CompanySeq=@c AND EmpSeq=@e AND UMEmpType=3059006`);
  return rs.recordset.map((r) => Number(r.CustSeq));
}

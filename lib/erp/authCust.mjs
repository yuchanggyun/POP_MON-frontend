// 협력사 판정 2단계 (스펙 §4 2026-07-22 교정):
// ① _TCAUser.CustSeq ≠ 0 (직결형) ② EmpSeq → _TDAEmpOutContract(UMEmpType=3059006) → CustSeq (외주계약형 803계정)

/**
 * ★"협력사인데 유효 계약이 없다" 를 나타내는 센티널.
 *
 * ⚠ **0을 쓰면 안 된다.** 이 시스템에서 `custSeq === 0` 은 "협력사 아님" 이 아니라 **사내**이고,
 *   사내는 **전 거래처 조회**가 된다(`scope.mjs` `resolveCustScope`: 0 → `forced:false`).
 *   즉 만료된 협력사를 0으로 떨어뜨리면 **차단이 아니라 권한 상승**이다 — 정확히 반대다.
 *   (2026-08-06 이 필터를 처음 넣을 때 실제로 그렇게 짰다가 잡았다. 기록해 둔다.)
 *
 * 음수는 `resolveCustScope` 와 `ospScope.resolveScope` 가 **거부**로 해석한다.
 */
export const CUST_SEQ_CONTRACT_EXPIRED = -1;

/**
 * @param baseCustSeq       `_TCAUser.CustSeq` (직결형)
 * @param contractCustSeqs  **유효한** 외주계약의 CustSeq 목록
 * @param hasAnyContract    유효 여부와 무관하게 외주계약 이력이 하나라도 있는가
 */
export function resolveEffectiveCustSeq(baseCustSeq, contractCustSeqs, hasAnyContract = false) {
  const base = Number(baseCustSeq) || 0;
  if (base !== 0) return base;
  const valid = (contractCustSeqs ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (valid.length) return Math.min(...valid);
  // 계약 이력이 있는데 유효한 게 없다 = 만료/해지된 협력사 → 사내로 승격시키지 않고 거부한다.
  return hasAnyContract ? CUST_SEQ_CONTRACT_EXPIRED : 0;
}

/**
 * ★계약 유효성 필터 (2026-08-06 추가) — 만료·해지된 계약으로는 협력사 권한이 서지 않게 한다.
 *
 * 왜 넣었나: 종전 쿼리에는 기간 조건이 아예 없어 **계약이 끝나도 custSeq 가 계속 부여**됐다.
 *   지금 당장 새는 것은 아니다 — `.206` 실측(2026-08-06) 849건 중
 *   무기한(`99991231`) **845** / 미래종료(2099년) **3** / **만료 1** / `IsDisabled='1'` **0**.
 *   만료 1건(EmpSeq 2788 · 현대아이티앤이 · 2022-12-31 종료)의 계정은 **로그인 이력이 없다.**
 *   즉 **현재 실노출 0**이지만, 앞으로 계약이 끝나면 그때도 아무도 모른다. 그래서 미리 막는다.
 *
 * ★판정은 보수적으로 한다 — **명백히 만료된 것만 막는다.**
 *   과하게 막으면 정상 협력사 802계정이 통째로 차단되는데, 그건 이 필터가 막으려는 위험보다
 *   훨씬 큰 사고다. 그래서 `ContractEndDate` 가 **8자리 형식일 때만** 비교하고
 *   NULL·공백·비정상 길이는 통과시킨다(실측상 그런 행은 0건이라 실제 완화 효과도 0이다).
 *
 * 무회귀 증명: `lib/__smoke__/authCust.contractGate206.mjs` — 803계정 전수 대조.
 */
export async function fetchContractStatus(pool, companySeq, empSeq) {
  const empty = { valid: [], hasAny: false };
  if (!Number.isInteger(Number(empSeq)) || Number(empSeq) <= 0) return empty;
  const rs = await pool.request()
    .input('c', Number(companySeq)).input('e', Number(empSeq))
    .query(`SELECT DISTINCT CustSeq,
                   CASE WHEN ISNULL(LTRIM(RTRIM(IsDisabled)),'0') <> '1'
                         AND ( ContractEndDate IS NULL
                               OR LEN(LTRIM(RTRIM(ContractEndDate))) <> 8
                               OR LTRIM(RTRIM(ContractEndDate)) >= CONVERT(CHAR(8), GETDATE(), 112) )
                        THEN 1 ELSE 0 END AS IsValid
              FROM _TDAEmpOutContract WITH (NOLOCK)
             WHERE CompanySeq=@c AND EmpSeq=@e AND UMEmpType=3059006`);
  const rows = rs.recordset ?? [];
  return {
    valid: rows.filter((r) => Number(r.IsValid) === 1).map((r) => Number(r.CustSeq)),
    hasAny: rows.length > 0,
  };
}

/** @deprecated 유효 계약만 돌려준다 — "계약 이력 유무"를 알 수 없어 만료 판정이 불가능하다. */
export async function fetchContractCustSeqs(pool, companySeq, empSeq) {
  return (await fetchContractStatus(pool, companySeq, empSeq)).valid;
}

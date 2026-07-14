// 세션 페이로드 → OSP 데이터 접근 스코프. 순수 함수(DB/IO 없음).
// 규칙: 외주업체 계정(UserType 1002 + CustSeq>0)은 자기 custSeq만(scoped). 그 외는 전체.
export const VENDOR_USER_TYPE = 1002;

export function resolveScope(session) {
  if (!session || typeof session !== 'object') return { authed: false, scoped: false, custSeq: 0 };
  const userType = Number(session.userType);
  const custSeq = Number(session.custSeq);
  if (userType === VENDOR_USER_TYPE && Number.isFinite(custSeq) && custSeq > 0) {
    return { authed: true, scoped: true, custSeq };
  }
  return { authed: true, scoped: false, custSeq: 0 };
}

// 대상 행의 CustSeq가 스코프에서 접근 가능한가. 미스코프(내부)면 항상 허용.
export function ownershipVerdict(rowCustSeq, scope) {
  if (!scope || !scope.scoped) return { allowed: true };
  return { allowed: Number(rowCustSeq) === Number(scope.custSeq) };
}

// 세션 페이로드 → OSP 데이터 접근 스코프. 순수 함수(DB/IO 없음).
//
// 규칙(2026-08-23 개정): **유효 custSeq 를 가진 계정은 자기 custSeq 만**(scoped). 사내(0)는 전체.
//
// ⚠ **이전 규칙은 `UserType === 1002 && custSeq > 0` 이었고, 실데이터에서 거의 아무도 스코프하지 못했다.**
//   `.206` 실측(2026-08-23) — 협력사 계정 805명 중
//     · 외주계약형 **804명이 전부 `UserType=1001`(내부사용자)** · 최근 1년 로그인 **238명**
//     · `UserType=1002`(외부사용자)는 **직결형 1명**뿐이고 최근 1년 로그인 **0명**
//   즉 스코핑이 걸리는 유일한 계정은 로그인조차 하지 않는다. 실사용 협력사 804명은
//   `scoped:false` 로 떨어져 **전 업체의 작업대기 목록**(`flattenWorklist` L15 필터가 건너뛴다)을 보고,
//   `ownershipVerdict` 도 항상 allowed 라 **타사 작업세션 시작/종료/일시정지/삭제까지 통과**했다.
//
// ★`UserType` 은 이 시스템에서 "외부 여부"의 신뢰할 수 있는 표지가 아니다.
//   실제 표지는 **유효 custSeq 보유**이며, 그 값은 `authCust.resolveEffectiveCustSeq` 가
//   직결형(`_TCAUser.CustSeq`) + 외주계약형(`_TDAEmpOutContract`) 2단계로 이미 산정한다.
//   SCM 쪽 `scope.mjs resolveCustScope` 도 같은 기준(custSeq≠0)을 쓴다 — 두 스코프를 일치시킨다.
export const VENDOR_USER_TYPE = 1002;

export function resolveScope(session) {
  if (!session || typeof session !== 'object') return { authed: false, scoped: false, custSeq: 0 };
  const userType = Number(session.userType);
  const custSeq = Number(session.custSeq);
  // ★음수 = 협력사인데 유효 계약이 없음(authCust.mjs CUST_SEQ_CONTRACT_EXPIRED).
  //   여기서 scoped:false 로 떨어뜨리면 **전체 조회**가 되어 차단이 권한 상승으로 뒤집힌다.
  //   그래서 "스코프됨 + 어떤 행과도 매칭되지 않는 값"으로 둬 사실상 거부한다.
  if (Number.isFinite(custSeq) && custSeq < 0) {
    return { authed: true, scoped: true, custSeq };
  }
  // custSeq > 0 이면 UserType 과 무관하게 스코프한다(위 주석 §규칙 개정).
  if (Number.isFinite(custSeq) && custSeq > 0) {
    return { authed: true, scoped: true, custSeq };
  }
  return { authed: true, scoped: false, custSeq: 0 };
}

// 대상 행의 CustSeq가 스코프에서 접근 가능한가. 미스코프(내부)면 항상 허용.
export function ownershipVerdict(rowCustSeq, scope) {
  if (!scope || !scope.scoped) return { allowed: true };
  return { allowed: Number(rowCustSeq) === Number(scope.custSeq) };
}

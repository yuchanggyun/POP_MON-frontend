// app/(protected)/svc/process/_lib/calc.ts
// 투입자재(SS2) 금액 파생계산 — 순수함수.
//
// ⚠ 잠정 규칙(P2): 원화면 계산은 시트 Formula 가 아니라 Lua 이벤트에 있어(시트 메타 Formula
//   전부 공란 실측), 표준 부가세 규칙으로 재현한다. P5(저장 배선) 전 Lua 실측으로 확정한다.
//   - 부가세 미포함(isInclusedVAT=false): 금액=round(수량×단가), 부가세=round(금액×율/100),
//     합계=금액+부가세
//   - 부가세 포함(isInclusedVAT=true): 합계=round(수량×단가), 금액=round(합계/(1+율/100)),
//     부가세=합계-금액
//   기본 부가세율 10%(VATRate 시트 컬럼 실측 존재 — 행 단위 오버라이드 허용).
//   원화 환산(DomAmt/DomVat/DomTotalAmt)은 환율 계약(Lua) 미확정으로 P2 범위 밖.

export interface MaterialAmounts {
  curAmt: number;
  curVat: number;
  totalAmt: number;
}

export function computeMaterialAmounts(
  qty: number,
  price: number,
  isInclusedVAT: boolean,
  vatRate = 10,
): MaterialAmounts {
  const q = Number.isFinite(qty) ? qty : 0;
  const p = Number.isFinite(price) ? price : 0;
  const r = Number.isFinite(vatRate) && vatRate >= 0 ? vatRate : 10;
  if (isInclusedVAT) {
    const totalAmt = Math.round(q * p);
    const curAmt = Math.round(totalAmt / (1 + r / 100));
    return { curAmt, curVat: totalAmt - curAmt, totalAmt };
  }
  const curAmt = Math.round(q * p);
  const curVat = Math.round((curAmt * r) / 100);
  return { curAmt, curVat, totalAmt: curAmt + curVat };
}

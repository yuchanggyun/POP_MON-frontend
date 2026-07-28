// api.compute.spec.ts
// computeItemAmounts 순수 계산함수 단위테스트 — curAmt=round(qty*price), curVat=round(curAmt*0.1), totalAmt=curAmt+curVat
import { describe, it, expect } from 'vitest';
import { computeItemAmounts } from './api';

describe('computeItemAmounts', () => {
  it('qty=3, price=1000 → curAmt 3000 / curVat 300 / totalAmt 3300', () => {
    expect(computeItemAmounts(3, 1000)).toEqual({ curAmt: 3000, curVat: 300, totalAmt: 3300 });
  });

  it('qty=0, price=0 → 전부 0', () => {
    expect(computeItemAmounts(0, 0)).toEqual({ curAmt: 0, curVat: 0, totalAmt: 0 });
  });
});

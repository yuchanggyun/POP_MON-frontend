import {
  assertPlanResultSpWhitelisted,
  buildEnvelope,
  PLAN_RESULT_SP_WHITELIST,
} from './plan-result.util';

describe('plan-result.util', () => {
  it('whitelist에 저장/체크 SP가 없다 (GET 전용 계약)', () => {
    for (const sp of Object.keys(PLAN_RESULT_SP_WHITELIST)) {
      expect(sp).not.toMatch(/Save|Update|Delete|Check|Create|Batch/i);
    }
  });

  it('미등재 SP는 assert에서 throw', () => {
    expect(() => assertPlanResultSpWhitelisted('_SPDSFCWorkReportSave')).toThrow(
      'SP not whitelisted',
    );
  });

  it('buildEnvelope는 DataBlock1 봉투 + XML 이스케이프', () => {
    expect(buildEnvelope({ StdDate: '20260701', Name: 'A&B<C>' })).toBe(
      '<ROOT><DataBlock1><StdDate>20260701</StdDate><Name>A&amp;B&lt;C&gt;</Name></DataBlock1></ROOT>',
    );
  });
});

import {
  POP_WORK_ENTRY_SP_WHITELIST,
  assertPopSpWhitelisted,
  buildPopEnvelope,
} from './pop-work-entry.sp.util';

describe('pop-work-entry.sp.util', () => {
  describe('assertPopSpWhitelisted (read-only gate)', () => {
    it('조회 5종은 통과한다', () => {
      for (const sp of Object.keys(POP_WORK_ENTRY_SP_WHITELIST)) {
        expect(() => assertPopSpWhitelisted(sp)).not.toThrow();
      }
    });

    it('쓰기 SP는 차단한다', () => {
      const writeSps = [
        'evdm_SPDNewPOPDailyWorkATSave',
        'evdm_SPDNewPOPDailyWorkStopSave',
        'evdm_SPDNewPOPDailyWorkerDelete',
        'evdm_SPDNewPOPDailyWorkIndividualSave',
        'evdm_SPDPOPProcTypeInfoChkSave',
      ];
      for (const sp of writeSps) {
        expect(() => assertPopSpWhitelisted(sp)).toThrow(/not whitelisted/);
      }
    });

    it('임의 문자열/인젝션 시도도 차단한다', () => {
      expect(() => assertPopSpWhitelisted('sp_help; DROP TABLE x')).toThrow();
      expect(() => assertPopSpWhitelisted('')).toThrow();
    });
  });

  describe('buildPopEnvelope', () => {
    it('DataBlock1 봉투를 생성한다', () => {
      expect(buildPopEnvelope({ FactUnit: 4, ShopCode: 0 })).toBe(
        '<ROOT><DataBlock1><FactUnit>4</FactUnit><ShopCode>0</ShopCode></DataBlock1></ROOT>',
      );
    });

    it('XML 특수문자를 이스케이프한다', () => {
      const xml = buildPopEnvelope({ ProdPlanNo: `A<&>"'B` });
      expect(xml).toContain(
        '<ProdPlanNo>A&lt;&amp;&gt;&quot;&apos;B</ProdPlanNo>',
      );
    });

    it('null/undefined는 빈 태그로 만든다', () => {
      expect(buildPopEnvelope({ SerialNo: null })).toBe(
        '<ROOT><DataBlock1><SerialNo></SerialNo></DataBlock1></ROOT>',
      );
    });
  });
});

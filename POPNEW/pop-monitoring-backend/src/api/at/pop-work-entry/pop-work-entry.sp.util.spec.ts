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

// ---- 라인 전용 페이지 프로파일 (스펙 docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md §2)
import {
  POP_LINE_KEYS,
  POP_LINE_PROFILES,
  resolvePopLine,
} from './pop-work-entry.sp.util';

describe('POP_LINE_PROFILES (라인 전용 페이지, 스펙 §2)', () => {
  it('라인 5종의 factUnit·부서·구역출처가 정본과 일치한다', () => {
    expect(POP_LINE_KEYS).toEqual(['fe', 'cp-assy', 'cp-fab', 'rd', 'at']);
    expect(POP_LINE_PROFILES['fe']).toEqual({ key: 'fe', factUnit: 3, depts: [20, 949], zoneSource: 'terminal' });
    expect(POP_LINE_PROFILES['cp-assy']).toEqual({
      key: 'cp-assy',
      factUnit: 2,
      depts: [19],
      zoneSource: 'terminal',
      zoneExclude: /제관/,
    });
    expect(POP_LINE_PROFILES['cp-fab']).toEqual({
      key: 'cp-fab',
      factUnit: 2,
      depts: [852],
      zoneSource: 'location',
      zoneInclude: /제관/,
    });
    expect(POP_LINE_PROFILES['rd']).toEqual({ key: 'rd', factUnit: 6, depts: [176], zoneSource: 'location' });
    expect(POP_LINE_PROFILES['at']).toEqual({ key: 'at', factUnit: 4, depts: [941], zoneSource: 'terminal' });
  });

  it('resolvePopLine: undefined→null, 등재 키→프로파일, 미등재→예외', () => {
    expect(resolvePopLine(undefined)).toBeNull();
    expect(resolvePopLine('cp-fab')?.depts).toEqual([852]);
    expect(() => resolvePopLine('xx')).toThrow(/unknown line/);
    expect(() => resolvePopLine('')).toThrow(/unknown line/);
  });
});

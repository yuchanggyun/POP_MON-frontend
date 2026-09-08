import { findProcMapEntry } from './proc.transformer';
import { PROC_MAP } from '../constants/proc-map.const';

/**
 * DR(드릴)사업부 공정 매핑 회귀.
 *
 * 설계: docs/superpowers/specs/2026-09-08-monit-dr-4screens-design.md §4
 * 공정명 원천: EVDM_TPDPOPProcType 317~323
 *   (측정: ERP-DB-MAIN / EVDM · 2026-09-08 09:47 · READ-ONLY)
 */
describe('PROC_MAP — DR 사업부', () => {
  const DR_CASES: ReadonlyArray<[string, string]> = [
    ['DR_TH_작업장치조립', 'drWorkDeviceAssembly'],
    ['DR_TH_하부공정', 'drLowerProcess'],
    ['DR_TH_메인공정', 'drMainProcess'],
    ['DR_TH_전장공정', 'drElectricProcess'],
    ['DR_TH_상부공정', 'drUpperProcess'],
    ['DR_TH_출하공정', 'drShipProcess'],
    ['DR_TH_장비검수', 'drEquipInspection'],
  ];

  it.each(DR_CASES)('%s → %s', (dbName, expected) => {
    expect(findProcMapEntry(dbName)?.processName).toBe(expected);
  });

  /**
   * ★ 이 파일의 핵심.
   * CP 키워드 '메인'(2자)은 부분문자열이라 'DR_TH_메인공정'에도 걸린다.
   * 최장 키워드 우선 규칙이 살아 있어야만 DR 항목이 이긴다.
   * (2026-09-08 운영에서 '붐'이 CP_BP_붐탑재를 가로챈 것과 같은 유형)
   */
  it('CP 키워드 "메인"이 DR_TH_메인공정을 선점하지 않는다', () => {
    expect(findProcMapEntry('DR_TH_메인공정')?.processName).not.toBe(
      'mainAssembly',
    );
  });

  it('DR 항목 추가가 CP 매핑을 바꾸지 않는다', () => {
    const CP_CASES: ReadonlyArray<[string, string]> = [
      ['CP_BP_드라이브유닛조립', 'driveUnitAssembly'],
      ['CP_BP_코어펌프조립', 'corePumpAssembly'],
      ['CP_BP_레그조립', 'legAssembly'],
      ['CP_BP_샤시개조', 'chassisModification'],
      ['CP_BP_메인조립', 'mainAssembly'],
      ['CP_BP_샤시탑재', 'chassisMount'],
      ['CP_BP_붐조립', 'boomAssembly'],
      ['CP_BP_붐탑재', 'boomMount'],
      ['CP_BP_시험', 'test'],
      ['CP_BP_액세서리', 'accessory'],
      ['CP_BP_완성검사', 'finalInspection'],
      ['CP_BP_확인검사', 'confirmInspection'],
      ['CP_BP_도장', 'painting'],
      ['CP_BP_바디', 'body'],
      ['CP_BP_전기', 'electric'],
      ['FE_사다리조립', 'ladder'],
      ['FE_턴테이블조립', 'turntable'],
      ['FE_물펌프조립', 'waterPump'],
      ['AT_파워셀조립', 'breakerAssembly'],
      ['비가동', 'idle'],
    ];
    for (const [dbName, expected] of CP_CASES) {
      expect(findProcMapEntry(dbName)?.processName).toBe(expected);
    }
  });

  it('processName 은 전 항목 유일하다', () => {
    const names = PROC_MAP.map((e) => e.processName);
    expect(new Set(names).size).toBe(names.length);
  });
});

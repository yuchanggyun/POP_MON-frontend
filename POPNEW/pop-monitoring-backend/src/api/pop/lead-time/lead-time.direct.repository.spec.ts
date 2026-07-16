import { buildCompletedUnitsSql } from './lead-time.direct.repository';

describe('buildCompletedUnitsSql', () => {
  it('chkinfo는 ChkInfo comp, GoodIn 미포함', () => {
    const s = buildCompletedUnitsSql('chkinfo');
    expect(s).toContain('EVDM_TPDPOPProcTypeChkInfo');
    expect(s).toContain("CompleteYN = '1'");
    expect(s).not.toContain('_TPDSFCGoodIn');
  });

  it('goodin은 WorkOrder⋈GoodIn comp, ChkInfo 미포함', () => {
    const s = buildCompletedUnitsSql('goodin');
    expect(s).toContain('_TPDSFCWorkOrder');
    expect(s).toContain('_TPDSFCGoodIn');
    expect(s).not.toContain('EVDM_TPDPOPProcTypeChkInfo');
  });

  it('공유 구간(#base·음수카운트)은 두 mode 동일', () => {
    for (const mode of ['chkinfo', 'goodin'] as const) {
      const s = buildCompletedUnitsSql(mode);
      expect(s).toContain('INTO #base');
      expect(s).toContain('WHERE ActualDays >= 0');
      expect(s).toContain('excludedNegative');
    }
  });
});

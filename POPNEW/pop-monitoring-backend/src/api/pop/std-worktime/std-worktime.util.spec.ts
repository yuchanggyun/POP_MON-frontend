import * as sql from 'mssql';
import {
  assertStdWorktimeSpWhitelisted,
  buildEnvelope,
  isStdWorktimeOrderBySp156Error,
  mapStdWorktimeRow,
  STD_WORKTIME_SP_WHITELIST,
} from './std-worktime.util';

describe('std-worktime.util', () => {
  it('whitelist에 저장/체크 SP가 없다 (GET 전용 계약)', () => {
    for (const sp of Object.keys(STD_WORKTIME_SP_WHITELIST)) {
      expect(sp).not.toMatch(/Save|Update|Delete|Check|Create|Batch/i);
    }
  });

  it('미등재 SP는 assert에서 throw', () => {
    expect(() =>
      assertStdWorktimeSpWhitelisted('evdm_SPDNewPOPDailyWorkATSave'),
    ).toThrow('SP not whitelisted');
  });

  it('buildEnvelope는 DataBlock1 봉투 + XML 이스케이프', () => {
    expect(buildEnvelope({ FactUnit: 3, SerialNo: 'A&B<C>' })).toBe(
      '<ROOT><DataBlock1><FactUnit>3</FactUnit>' +
        '<SerialNo>A&amp;B&lt;C&gt;</SerialNo></DataBlock1></ROOT>',
    );
  });

  describe('mapStdWorktimeRow (브리프 C표 매핑 순수함수)', () => {
    it('원시 컬럼을 camelCase로 매핑한다', () => {
      expect(
        mapStdWorktimeRow({
          TemplateSeq: 3,
          ProdPlanNo: 'FE202412010002',
          ModelName: 'ESPVS',
          SerialNo: '2025001',
          Process1: '[ESPVS[전기]전체전기작업] 실적:77 / 표준:9 / %:861%',
          Process2: null,
          Process3: null,
          Process4: null,
          Process5: null,
        }),
      ).toEqual({
        templateSeq: 3,
        prodPlanNo: 'FE202412010002',
        modelName: 'ESPVS',
        serialNo: '2025001',
        process1: '[ESPVS[전기]전체전기작업] 실적:77 / 표준:9 / %:861%',
        process2: null,
        process3: null,
        process4: null,
        process5: null,
      });
    });

    it('null 문자열 컬럼은 빈 문자열로, Process는 null 유지', () => {
      expect(
        mapStdWorktimeRow({
          TemplateSeq: 3,
          ProdPlanNo: 'FE202412010002',
          ModelName: null,
          SerialNo: null,
          Process1: null,
          Process2: null,
          Process3: null,
          Process4: null,
          Process5: null,
        }),
      ).toMatchObject({ modelName: '', serialNo: '', process1: null });
    });
  });

  describe('isStdWorktimeOrderBySp156Error (브리프 F/H.1 — 0건 시 SP 결함 흡수 판정)', () => {
    it('mssql RequestError number===156 은 true', () => {
      const err = new sql.RequestError(
        "Incorrect syntax near the keyword 'ORDER'.",
        'EREQUEST',
      );
      err.number = 156;
      expect(isStdWorktimeOrderBySp156Error(err)).toBe(true);
    });

    it('다른 번호의 RequestError는 false (rethrow 대상)', () => {
      const err = new sql.RequestError('Invalid object name.', 'EREQUEST');
      err.number = 208;
      expect(isStdWorktimeOrderBySp156Error(err)).toBe(false);
    });

    it('RequestError가 아닌 에러는 false', () => {
      expect(isStdWorktimeOrderBySp156Error(new Error('generic'))).toBe(
        false,
      );
    });
  });
});

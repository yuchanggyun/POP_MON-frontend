import {
  POP_WRITE_CHAINS,
  POP_WRITE_SP_WHITELIST,
  buildWriteEnvelope,
  recordsToRows,
  hasErrorRows,
} from './pop-work-entry.write.util';

describe('pop-work-entry.write.util', () => {
  it('쓰기 체인은 승인된 SP만 포함한다 (2026-07-06 전체 승인 범위)', () => {
    expect([...POP_WRITE_SP_WHITELIST].sort()).toEqual([
      // 멀티작업관리 (팝업 2003759)
      'evdm_SPDNewPOPDailyMultiWorkerActualQtyUpdate',
      'evdm_SPDNewPOPDailyMultiWorkerEndSave',
      'evdm_SPDNewPOPDailyMultiWorkerGroupDeleteSave',
      'evdm_SPDNewPOPDailyMultiWorkerStartCheck',
      'evdm_SPDNewPOPDailyMultiWorkerStartSave',
      'evdm_SPDNewPOPDailyMultiWorkerStopSave',
      // 시작/종료/삭제/중단/시간수정 (메인 화면)
      'evdm_SPDNewPOPDailyWorkATSave',
      'evdm_SPDNewPOPDailyWorkCheck',
      'evdm_SPDNewPOPDailyWorkIndividualSave',
      'evdm_SPDNewPOPDailyWorkStopSave',
      // 비가동 4단 체인 (팝업 2003806)
      'evdm_SPDPOPDailyWorkAllMasterSave',
      'evdm_SPDPOPDailyWorkAllPOPWorkerSave',
      'evdm_SPDPOPDailyWorkAllSubSave',
      'evdm_SPDPOPDailyWorkTimeUpdate',
      // 공정이상 (팝업 2003747)
      'evdm_SPDPOPProcErrorCheck',
      'evdm_SPDPOPProcErrorSave',
      // 공정흐름진행관리 실적입력저장 (2003810, 서비스 2003282)
      'evdm_SPDPOPProcTypeInfoChkSave',
    ]);
    expect(POP_WRITE_CHAINS.workSave.map((s) => s.input)).toEqual([
      'original',
      'previous',
      'previous',
    ]);
    // 비가동 체인은 서비스 컨텍스트가 단계별로 다름 (2003138/2003127)
    expect(POP_WRITE_CHAINS.downTimeSave.map((s) => s.serviceSeq)).toEqual([
      2003138, 2003138, 2003138, 2003127,
    ]);
  });

  describe('buildWriteEnvelope', () => {
    it('행마다 CommonHeader + 데이터 필드를 직렬화한다', () => {
      const xml = buildWriteEnvelope([
        { EmpSeq: 1, State: 'Ins' },
        { EmpSeq: 2, State: 'Ins' },
      ]);
      expect(xml).toMatch(/^<ROOT><DataBlock1>.*<\/DataBlock1><DataBlock1>.*<\/DataBlock1><\/ROOT>$/);
      expect(xml).toContain('<IDX_NO>1</IDX_NO>');
      expect(xml).toContain('<IDX_NO>2</IDX_NO>');
      expect(xml).toContain('<Status>0</Status>');
      expect(xml).toContain('<EmpSeq>2</EmpSeq>');
      expect(xml).toContain('<State>Ins</State>');
    });

    it('null/undefined 필드는 생략하고 특수문자는 이스케이프한다', () => {
      const xml = buildWriteEnvelope([{ ProcName: 'A<&>B', WorkSerl: null }]);
      expect(xml).toContain('<ProcName>A&lt;&amp;&gt;B</ProcName>');
      expect(xml).not.toContain('<WorkSerl>');
    });
  });

  describe('recordsToRows', () => {
    it('Date는 YYYYMMDD로, null은 제거한다', () => {
      const rows = recordsToRows([
        { WorkingDate: new Date(2026, 6, 6), WorkSeq: 7, Result: null },
      ]);
      expect(rows[0]).toEqual({ WorkingDate: '20260706', WorkSeq: 7 });
    });
  });

  describe('hasErrorRows', () => {
    it('Status != 0 행을 감지한다', () => {
      expect(hasErrorRows([{ Status: 0, Result: '' }])).toBe(false);
      expect(hasErrorRows([{ Status: 0, Result: '' }, { Status: 21, Result: 'X' }])).toBe(true);
      expect(hasErrorRows([])).toBe(false);
    });
  });
});

import { buildChkRows, ChkRowInput } from './pop-proc-flow-manage.util';
import { POP_WRITE_CHAINS, POP_WRITE_SP_WHITELIST } from './pop-work-entry.write.util';

const base: ChkRowInput = {
  prodPlanSeq: 12345,
  templateSeq: 7,
  procTypeSeq: 210,
  modelSeq: 2001042,
  serialNo: '1033',
  workingIssue: null,
  remark: '비고',
  completeDate: '20260115',
  completeYN: '0',
};

describe('pop-proc-flow-manage.util', () => {
  describe('buildChkRows', () => {
    it('save 모드: WorkingTag=A + SaveType 빈문자 (SP가 존재여부로 A/U 재판정)', () => {
      const [row] = buildChkRows('save', [base]);
      expect(row.WorkingTag).toBe('A');
      expect(row.SaveType).toBe('');
      expect(row.ProdPlanSeq).toBe(12345);
      expect(row.TemplateSeq).toBe(7);
      expect(row.ProcTypeSeq).toBe(210);
      expect(row.ModelSeq).toBe(2001042);
      expect(row.SerialNo).toBe('1033');
      expect(row.Remark).toBe('비고');
      expect(row.CompleteDate).toBe('20260115');
      expect(row.CompleteYN).toBe('0');
    });

    it('toggle 모드: WorkingTag=U + SaveType=Indv, 단일 행만 허용', () => {
      const [row] = buildChkRows('toggle', [base]);
      expect(row.WorkingTag).toBe('U');
      expect(row.SaveType).toBe('Indv');
      expect(() => buildChkRows('toggle', [base, base])).toThrow(
        '완료/해제 토글은 단일 행만 허용됩니다.',
      );
    });

    it('delete 모드: 전 행 WorkingTag=D (SP DELETE 블록 D필터 부재 방어)', () => {
      const rows = buildChkRows('delete', [base, { ...base, procTypeSeq: 220 }]);
      expect(rows).toHaveLength(2);
      for (const r of rows) {
        expect(r.WorkingTag).toBe('D');
        expect(r.SaveType).toBe('');
      }
    });

    it('빈 행 배열은 거부한다', () => {
      expect(() => buildChkRows('save', [])).toThrow('저장할 행이 없습니다.');
    });

    it('null 지연사유/비고/완료일은 빈 문자열로 정규화한다', () => {
      const [row] = buildChkRows('save', [
        { ...base, workingIssue: null, remark: null, completeDate: null },
      ]);
      expect(row.WorkingIssue).toBe('');
      expect(row.Remark).toBe('');
      expect(row.CompleteDate).toBe('');
    });

    it('완료일은 8자리 숫자 또는 빈 값만 허용한다 (nchar(8) YYYYMMDD)', () => {
      expect(() =>
        buildChkRows('save', [{ ...base, completeDate: '2026-01-15' }]),
      ).toThrow('CompleteDate는 YYYYMMDD 8자리');
      const [ok] = buildChkRows('save', [{ ...base, completeDate: '  20260115  ' }]);
      expect(ok.CompleteDate).toBe('20260115'); // nchar 공백 트림
    });

    it('키 필드가 유효하지 않으면 거부한다', () => {
      expect(() =>
        buildChkRows('save', [{ ...base, prodPlanSeq: 0 }]),
      ).toThrow('ProdPlanSeq');
      expect(() =>
        buildChkRows('save', [{ ...base, procTypeSeq: -1 }]),
      ).toThrow('ProcTypeSeq');
      expect(() =>
        buildChkRows('save', [{ ...base, completeYN: '2' as '0' }]),
      ).toThrow('CompleteYN');
    });
  });
});

describe('procFlowChkWrite 체인 등록', () => {
  it('단일 스텝 + serviceSeq 2003282 + 화이트리스트 자동 파생', () => {
    const chain = POP_WRITE_CHAINS.procFlowChkWrite;
    expect(chain).toHaveLength(1);
    expect(chain[0].sp).toBe('evdm_SPDPOPProcTypeInfoChkSave');
    expect(chain[0].input).toBe('original');
    expect(chain[0].serviceSeq).toBe(2003282);
    expect(POP_WRITE_SP_WHITELIST.has('evdm_SPDPOPProcTypeInfoChkSave')).toBe(true);
  });
});

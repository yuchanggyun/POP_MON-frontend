import {
  buildQueryEnvelope, buildWriteEnvelope, recordsToRows, hasErrorRows,
} from './envelope.util';
import { spWhitelist, MetaCrudRegistry } from './meta-crud.types';

describe('envelope.util', () => {
  it('조회 봉투: DataBlock1 단일 + XML 이스케이프', () => {
    expect(buildQueryEnvelope({ ProcLocName: 'A<B&C', BizUnit: 0 })).toBe(
      '<ROOT><DataBlock1><ProcLocName>A&lt;B&amp;C</ProcLocName><BizUnit>0</BizUnit></DataBlock1></ROOT>',
    );
  });

  it('조회 봉투: null/undefined 필드 생략', () => {
    expect(buildQueryEnvelope({ A: 1, B: null, C: undefined })).toBe(
      '<ROOT><DataBlock1><A>1</A></DataBlock1></ROOT>',
    );
  });

  it('쓰기 봉투: CommonHeader 기본값 + 행 값 우선', () => {
    const xml = buildWriteEnvelope([{ WorkingTag: 'D', ProcLocSeq: 157 }]);
    expect(xml).toContain('<WorkingTag>D</WorkingTag>');
    expect(xml).toContain('<IDX_NO>1</IDX_NO>');
    expect(xml).toContain('<Status>0</Status>');
    expect(xml).toContain('<ProcLocSeq>157</ProcLocSeq>');
  });

  it('쓰기 봉투: 행별 IDX_NO 증가', () => {
    const xml = buildWriteEnvelope([{ WorkingTag: 'A' }, { WorkingTag: 'A' }]);
    expect(xml).toContain('<IDX_NO>2</IDX_NO>');
    expect(xml.match(/<DataBlock1>/g)).toHaveLength(2);
  });

  it('recordsToRows: Date→YYYYMMDD, null 제거', () => {
    const rows = recordsToRows([{ D: new Date(2026, 6, 7), N: null, S: 'x' }]);
    expect(rows).toEqual([{ D: '20260707', S: 'x' }]);
  });

  it('hasErrorRows: Status!=0 감지', () => {
    expect(hasErrorRows([{ Status: 0 }, { Status: 6 }])).toBe(true);
    expect(hasErrorRows([{ Status: 0 }])).toBe(false);
    expect(hasErrorRows([{}])).toBe(false);
  });
});

describe('meta-crud.types', () => {
  it('spWhitelist: 조회+체인 SP 합집합', () => {
    const reg: MetaCrudRegistry = {
      screenKey: 't', pgmSeq: 1, defaultServiceSeq: 1, writeGateEnvKey: 'X',
      queries: { list: { sp: 'SpQ' } },
      chains: { save: [{ sp: 'SpC', input: 'original' }, { sp: 'SpS', input: 'previous' }] },
    };
    expect(spWhitelist(reg)).toEqual(new Set(['SpQ', 'SpC', 'SpS']));
  });
});

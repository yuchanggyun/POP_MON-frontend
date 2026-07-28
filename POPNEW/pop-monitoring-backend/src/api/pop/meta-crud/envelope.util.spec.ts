import {
  buildQueryEnvelope,
  buildWriteEnvelope,
  recordsToRows,
  hasErrorRows,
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
    // ROW_IDX는 0-based — work-entry 검증 규약(pop-work-entry.write.util.ts:99,
    // NET-ZERO ×4 실검증 통과: IDX_NO/DataSeq=i+1, ROW_IDX=i)
    expect(xml).toContain('<ROW_IDX>0</ROW_IDX>');
    expect(xml).toContain('<ROW_IDX>1</ROW_IDX>');
  });

  // ── DataSeq 채번 계약 (2026-07-28 QA R01 #2 / ARCH-01) ──────────────────────
  // _SCOMCreateSeq는 @Count(=A행 수)만 예약하고, Check SP는 `key = @Seq + DataSeq`로 신규키를 만든다.
  // 따라서 A행 DataSeq는 반드시 1..A행수 여야 한다. 전체 인덱스로 매기면 예약 범위를 벗어난 키가
  // 심어지고 **다음 신규 저장에서 PK 충돌**한다(1차 저장은 200 OK라 조회 테스트로는 안 잡힘).
  const dataSeqOf = (xml: string): { tag: string; seq: number }[] =>
    [
      ...xml.matchAll(
        /<WorkingTag>(\w)<\/WorkingTag>.*?<DataSeq>(\d+)<\/DataSeq>/g,
      ),
    ].map((m) => ({
      tag: m[1],
      seq: Number(m[2]),
    }));

  it('DataSeq: WorkingTag 그룹 내 1-based — [U,A]는 A가 1', () => {
    const xml = buildWriteEnvelope([
      { WorkingTag: 'U', ProcSeq: 10 },
      { WorkingTag: 'A', ProcName: 'X' },
    ]);
    expect(dataSeqOf(xml)).toEqual([
      { tag: 'U', seq: 1 },
      { tag: 'A', seq: 1 },
    ]);
    // IDX_NO는 전체 1-based 유지 (원본 클라이언트 봉투 규약)
    expect(xml).toContain('<IDX_NO>1</IDX_NO>');
    expect(xml).toContain('<IDX_NO>2</IDX_NO>');
  });

  it('DataSeq: [A,U,A] → A는 1,2 / U는 1', () => {
    const xml = buildWriteEnvelope([
      { WorkingTag: 'A' },
      { WorkingTag: 'U', ProcSeq: 7 },
      { WorkingTag: 'A' },
    ]);
    expect(dataSeqOf(xml)).toEqual([
      { tag: 'A', seq: 1 },
      { tag: 'U', seq: 1 },
      { tag: 'A', seq: 2 },
    ]);
  });

  it('DataSeq: A/U/D 3태그 혼합에서도 각 그룹이 1부터', () => {
    const xml = buildWriteEnvelope([
      { WorkingTag: 'D', ProcSeq: 1 },
      { WorkingTag: 'A' },
      { WorkingTag: 'U', ProcSeq: 2 },
      { WorkingTag: 'D', ProcSeq: 3 },
      { WorkingTag: 'A' },
    ]);
    expect(dataSeqOf(xml)).toEqual([
      { tag: 'D', seq: 1 },
      { tag: 'A', seq: 1 },
      { tag: 'U', seq: 1 },
      { tag: 'D', seq: 2 },
      { tag: 'A', seq: 2 },
    ]);
  });

  // ★ QA R02-5 — SP는 `@Count = COUNT(*) WHERE WorkingTag='A' AND **Status=0**` 으로 센다.
  //   엔진은 Status를 보지 않고 전체 A행에 1..N을 매기므로, Check가 일부 A행을 Status!=0으로
  //   떨어뜨리면 살아남은 A행의 DataSeq가 @Count를 넘을 수 있다.
  //   (현재는 hasErrorRows가 그 요청 자체를 롤백시켜 실피해가 없지만, 계약 차이는 명시해 둔다)
  it('한계 명시: 엔진은 Status를 모른다 — A행에 Status!=0이 섞이면 SP의 @Count와 어긋난다', () => {
    // Check SP가 첫 A행을 중복명으로 판정(Status!=0)했다고 가정하면 @Count=1이 되는데,
    // 엔진이 이미 매긴 두 번째 A행의 DataSeq는 2다 → @Seq+2는 예약(@Seq+1) 밖.
    const xml = buildWriteEnvelope([{ WorkingTag: 'A' }, { WorkingTag: 'A' }]);
    const aSeqs = dataSeqOf(xml)
      .filter((x) => x.tag === 'A')
      .map((x) => x.seq);
    expect(aSeqs).toEqual([1, 2]); // 엔진은 Status 무관하게 1..N
    // → 이 갭은 엔진이 메울 수 없다(Status는 SP가 정한다). 방어선은 hasErrorRows 롤백이다.
    //   executor가 Status!=0을 감지하면 트랜잭션을 되돌리므로 잘못된 키는 커밋되지 않는다.
    expect(hasErrorRows([{ Status: 0 }, { Status: 6 }])).toBe(true);
  });

  it('불변식: A행 DataSeq 집합 == {1..A행수} (채번 예약 범위와 일치)', () => {
    const rows = [
      { WorkingTag: 'U' },
      { WorkingTag: 'A' },
      { WorkingTag: 'D' },
      { WorkingTag: 'A' },
      { WorkingTag: 'U' },
      { WorkingTag: 'A' },
    ];
    const aSeqs = dataSeqOf(buildWriteEnvelope(rows))
      .filter((x) => x.tag === 'A')
      .map((x) => x.seq)
      .sort((a, b) => a - b);
    const aCount = rows.filter((r) => r.WorkingTag === 'A').length;
    expect(aSeqs).toEqual(Array.from({ length: aCount }, (_, i) => i + 1));
  });

  it('행이 DataSeq를 명시하면 그 값이 이긴다 (체인 2단계 보호)', () => {
    // 체인 `input:'previous'` 단계는 Check SP 출력행을 그대로 싣는데,
    // 그 행들은 temp 테이블의 확정 DataSeq를 갖고 있다. 엔진이 덮으면 체인이 깨진다.
    const xml = buildWriteEnvelope([
      { WorkingTag: 'A', DataSeq: 41 },
      { WorkingTag: 'A', DataSeq: 42 },
    ]);
    expect(dataSeqOf(xml)).toEqual([
      { tag: 'A', seq: 41 },
      { tag: 'A', seq: 42 },
    ]);
  });

  it('WorkingTag 미지정 행은 A로 취급되어 A 그룹 번호를 받는다', () => {
    const xml = buildWriteEnvelope([
      { ProcName: 'no-tag' },
      { WorkingTag: 'A' },
    ]);
    expect(dataSeqOf(xml)).toEqual([
      { tag: 'A', seq: 1 },
      { tag: 'A', seq: 2 },
    ]);
  });

  it('조회 봉투: dataBlock 지정 시 해당 블록명 사용', () => {
    expect(buildQueryEnvelope({ ProcSeq: 3 }, 'DataBlock2')).toBe(
      '<ROOT><DataBlock2><ProcSeq>3</ProcSeq></DataBlock2></ROOT>',
    );
  });

  it('조회 봉투: dataBlock 생략 시 DataBlock1 (화면1 무회귀)', () => {
    expect(buildQueryEnvelope({ A: 1 })).toBe(
      '<ROOT><DataBlock1><A>1</A></DataBlock1></ROOT>',
    );
  });

  it('쓰기 봉투: dataBlock 지정 시 각 행 블록명 사용', () => {
    const xml = buildWriteEnvelope([{ WorkingTag: 'A' }], 'DataBlock2');
    expect(xml).toContain('<DataBlock2>');
    expect(xml).toContain('</DataBlock2>');
    expect(xml).not.toContain('<DataBlock1>');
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

  // ★ ARCH-02 이슈2 — 재완화 봉쇄.
  //   Status는 `_TCAMessage.MessageClass`(71001=정보/71002=오류/71003=경고)다.
  //   "경고(71003)는 통과시켜야 원본과 같다"는 완화 요구가 반복해서 나올 자리인데,
  //   원본 K-WF가 Check·Save 모두 NextProcessType=135002(중단)이라 **전건 중단이 원본 동등**이다.
  //   또한 이 함수는 채번 봉인 역할도 겸한다(Status!=0 A행이 섞인 요청을 통째로 롤백).
  //   누가 클래스별 분기를 넣으면 아래가 깨진다.
  it('hasErrorRows: 경고(71003)도 오류(71002)도 정보(71001)도 전부 중단이다', () => {
    expect(hasErrorRows([{ Status: 71001 }])).toBe(true); // 삭제거부/전표거부 실측값
    expect(hasErrorRows([{ Status: 71002 }])).toBe(true);
    expect(hasErrorRows([{ Status: 71003 }])).toBe(true); // 중복 공정명 실측값
  });

  it('hasErrorRows: 정상행에 경고행이 하나만 섞여도 중단 (부분 커밋 금지)', () => {
    expect(
      hasErrorRows([{ Status: 0 }, { Status: 0 }, { Status: 71003 }]),
    ).toBe(true);
  });

  it('hasErrorRows: Status가 문자열로 와도 숫자로 판정한다', () => {
    expect(hasErrorRows([{ Status: '71003' }])).toBe(true);
    expect(hasErrorRows([{ Status: '0' }])).toBe(false);
  });
});

describe('meta-crud.types', () => {
  it('spWhitelist: 조회+체인 SP 합집합', () => {
    const reg: MetaCrudRegistry = {
      screenKey: 't',
      pgmSeq: 1,
      defaultServiceSeq: 1,
      writeGateEnvKey: 'X',
      queries: { list: { sp: 'SpQ' } },
      chains: {
        save: [
          { sp: 'SpC', input: 'original' },
          { sp: 'SpS', input: 'previous' },
        ],
      },
    };
    expect(spWhitelist(reg)).toEqual(new Set(['SpQ', 'SpC', 'SpS']));
  });
});

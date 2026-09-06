/**
 * 증명 E — `saveWork()` SQL 방출 특성화 (골든 기준선)
 *
 * 왜 필요한가 (설계서 `docs/superpowers/specs/2026-09-06-cp-fab-outsourcing-pages-design.md` §6.1):
 *   CP 붐제관 외주 페이지는 업체 귀속 5컬럼을 남겨야 하는데, 그 자리가
 *   이미 실행 중인 `INSERT EVDM_TPDPOPVirtDailyWorker` 다. 설계는 이 INSERT 의
 *   **컬럼 목록만** 늘리는 「가산 확장(AE-1~AE-5)」 을 유일한 허용 형태로 못 박았고,
 *   그 근거가 **「기존 호출자에게 발행되는 SQL 문장의 개수·순서·종류가 불변」(AE-2)** 이다.
 *
 * 이 파일이 그 불변을 기계로 증명한다. 기존 auth 스펙들은 서비스를 mock 하므로
 *   이 위반을 잡지 못한다 — 그래서 `mssql` 자체를 mock 해 발행 쿼리를 순서대로 수집한다.
 *
 * ⚠ 이 골든은 **외주 기능을 구현하기 전(코드 무변경 상태)** 에 캡처했다.
 *   구현 후에 뽑으면 RED 없는 GREEN 이라 아무것도 증명하지 못한다.
 *   ㉮(shape)·㉰(바인딩)·㉲(DTO)는 가산 확장 후에도 그대로 통과해야 한다.
 *   ㉯(컬럼 목록)만 「골든 12 + 정확히 5」 로 갱신되며, 그 변경은 diff 에 남아 검토 대상이 된다.
 */
import * as sql from 'mssql';
import { PopVirtWorkEntryProcRepository } from 'src/api/at/pop-virt-work-entry/pop-virt-work-entry.proc.repository';
import { VirtWorkSaveDto } from 'src/api/at/pop-virt-work-entry/dto/request/write.dto';

jest.mock('mssql', () => ({
  Transaction: jest.fn(),
  Request: jest.fn(),
  Int: 'Int',
  NChar: jest.fn((n: number) => `NChar(${n})`),
  NVarChar: jest.fn((n: number) => `NVarChar(${n})`),
  Decimal: jest.fn((p: number, s: number) => `Decimal(${p},${s})`),
  Bit: 'Bit',
  DateTime: 'DateTime',
}));

type QueryEvent = {
  kind: 'query';
  sql: string;
  inputs: [string, unknown, unknown][];
};
type Event = { kind: 'begin' | 'commit' | 'rollback' } | QueryEvent;

let log: Event[] = [];

/** 실 DB 없이 쿼리 응답을 텍스트로 라우팅한다. */
function routeRecordset(text: string): {
  recordset: Record<string, unknown>[];
  rowsAffected: number[];
} {
  const t = text.replace(/\s+/g, ' ');
  if (/SELECT DISTINCT K\.EmpSeq/.test(t)) return { recordset: [], rowsAffected: [0] };
  if (/SELECT FactUnit FROM EVDM_TPDPOPVirtWorkOrder/.test(t))
    return { recordset: [{ FactUnit: 2 }], rowsAffected: [1] };
  if (/FROM EVDM_TPDPOPVirtPlanProc/.test(t))
    return { recordset: [{ ok: 1 }], rowsAffected: [1] };
  if (/INSERT EVDM_TPDPOPVirtDailyWork\b/.test(t))
    return { recordset: [{ VirtWorkSeq: 99001 }], rowsAffected: [1] };
  return { recordset: [], rowsAffected: [1] };
}

function installMocks(): void {
  log = [];
  const tx = {
    begin: jest.fn(async () => {
      log.push({ kind: 'begin' });
    }),
    commit: jest.fn(async () => {
      log.push({ kind: 'commit' });
    }),
    rollback: jest.fn(async () => {
      log.push({ kind: 'rollback' });
    }),
  };
  const TransactionMock = sql.Transaction as unknown as jest.Mock;
  TransactionMock.mockReset();
  TransactionMock.mockImplementation(() => tx);

  const RequestMock = sql.Request as unknown as jest.Mock;
  RequestMock.mockReset();
  RequestMock.mockImplementation(() => {
    const inputs: [string, unknown, unknown][] = [];
    const req = {
      input: jest.fn((name: string, type: unknown, value: unknown) => {
        inputs.push([name, type, value]);
        return req;
      }),
      query: jest.fn(async (text: string) => {
        log.push({ kind: 'query', sql: text, inputs: [...inputs] });
        return routeRecordset(text);
      }),
    };
    return req;
  });
}

function newRepo(): PopVirtWorkEntryProcRepository {
  const mssql = { getPool: jest.fn(() => ({}) as never), request: jest.fn() };
  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  };
  return new PopVirtWorkEntryProcRepository(mssql as never, logger as never);
}

/** 발행 문장을 종류로 요약 — ㉮ 골든 시퀀스 비교용 */
function shape(events: Event[]): string[] {
  return events.map((e) => {
    if (e.kind !== 'query') return e.kind;
    const t = e.sql.replace(/\s+/g, ' ').trim();
    if (/SELECT DISTINCT K\.EmpSeq FROM EVDM_TPDPOPVirtDailyWorker/.test(t)) return 'dup:virt';
    if (/SELECT DISTINCT K\.EmpSeq FROM EVDM_TPDPOPDailyWorker/.test(t)) return 'dup:real';
    if (/SELECT FactUnit FROM EVDM_TPDPOPVirtWorkOrder/.test(t)) return 'order:factunit';
    if (/FROM EVDM_TPDPOPVirtPlanProc/.test(t)) return 'prockey:check';
    if (/INSERT EVDM_TPDPOPVirtDailyWork\b/.test(t)) return 'insert:work';
    if (/INSERT EVDM_TPDPOPVirtDailyWorker\b/.test(t)) return 'insert:worker';
    return `other:${t.slice(0, 40)}`;
  });
}

function workerInsertEvent(events: Event[]): QueryEvent {
  const ev = events.find(
    (e): e is QueryEvent =>
      e.kind === 'query' && /INSERT EVDM_TPDPOPVirtDailyWorker\b/.test(e.sql),
  );
  if (!ev) throw new Error('INSERT EVDM_TPDPOPVirtDailyWorker 문장이 발행되지 않았다');
  return ev;
}

/** INSERT VirtDailyWorker 의 컬럼 목록 파싱 — ㉯용 */
function workerInsertColumns(events: Event[]): string[] {
  const m = workerInsertEvent(events).sql.match(
    /INSERT EVDM_TPDPOPVirtDailyWorker\s*\(([^)]*)\)/,
  );
  if (!m) throw new Error('INSERT 컬럼 목록을 파싱하지 못했다');
  return m[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const startDto = (): VirtWorkSaveDto =>
  ({
    action: 'start',
    virtOrderSeq: 1234,
    procTypeSeq: 325,
    procSeq: 5001,
    empSeqs: [777],
    userSeq: 42,
  }) as VirtWorkSaveDto;

/** ㉮ 골든 — 가산 확장 후에도 이 배열은 바뀌면 안 된다 (AE-2) */
const GOLDEN_SHAPE = [
  'begin',
  'dup:virt',
  'dup:real',
  'order:factunit',
  'prockey:check',
  'insert:work',
  'insert:worker',
  'commit',
];

/** ㉯ 골든 — 가산 확장 시 여기에 정확히 5개가 더해진다 (AE-3) */
const GOLDEN_WORKER_COLUMNS = [
  'CompanySeq',
  'VirtWorkSeq',
  'WorkSerl',
  'EmpSeq',
  'EmpSerl',
  'DeptSeq',
  'WorkingDate',
  'WorkingHourFr',
  'WorkStatus',
  'ActualQty',
  'ProcErrorYN',
  'LastUserSeq',
];

/** 업체 귀속 5컬럼 — 가산 확장으로 더해질 것들 (안 E) */
const VENDOR_COLUMNS = ['VendorKey', 'CustSeq', 'VendorName', 'EntryPath', 'EntryIp'];

describe('증명 E — saveWork() SQL 방출 특성화 (골든)', () => {
  beforeEach(() => installMocks());

  it('㉮ 발행 문장의 개수·순서·종류가 골든과 일치한다 [AE-2]', async () => {
    const out = await newRepo().saveWork(startDto());
    expect(out).toEqual({ virtWorkSeq: 99001 });
    expect(shape(log)).toEqual(GOLDEN_SHAPE);
  });

  it('㉮-2 작업자가 n명이면 insert:worker 가 정확히 n회 — 그 외 문장은 불변', async () => {
    const dto = startDto();
    dto.empSeqs = [777, 888];
    await newRepo().saveWork(dto);
    const s = shape(log);
    expect(s.filter((x) => x === 'insert:worker')).toHaveLength(2);
    expect(s.filter((x) => x !== 'insert:worker')).toEqual(
      GOLDEN_SHAPE.filter((x) => x !== 'insert:worker'),
    );
  });

  it('㉯ INSERT VirtDailyWorker 컬럼 목록이 골든 12개다 [AE-3]', async () => {
    await newRepo().saveWork(startDto());
    const cols = workerInsertColumns(log);
    expect(cols).toEqual(GOLDEN_WORKER_COLUMNS);
    expect(cols).toHaveLength(12);
  });

  it('㉰ 업체 귀속 컬럼은 아직 바인딩되지 않는다 (확장 전 기준선) [AE-4]', async () => {
    await newRepo().saveWork(startDto());
    const names = workerInsertEvent(log).inputs.map((i) => i[0]);
    expect(names).toEqual(['VirtWorkSeq', 'WorkSerl', 'EmpSeq', 'Ymd', 'Hm', 'UserSeq']);
    for (const k of VENDOR_COLUMNS) expect(names).not.toContain(k);
  });

  it('㉲ VirtWorkSaveDto 에 업체 필드가 없다 — body 위조 차단 [AE-5]', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { getMetadataStorage } = require('class-validator');
    const props: string[] = Array.from(
      new Set(
        getMetadataStorage()
          .getTargetValidationMetadatas(VirtWorkSaveDto, '', false, false)
          .map((m: { propertyName: string }) => m.propertyName),
      ),
    );
    expect(props.length).toBeGreaterThan(0);
    for (const k of VENDOR_COLUMNS) {
      expect(props).not.toContain(k);
      expect(props).not.toContain(k[0].toLowerCase() + k.slice(1));
    }
  });
});

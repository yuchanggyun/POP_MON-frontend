/**
 * 사용자 결정 ⑦ (2026-09-06 "CP 잠그자") — CP(FactUnit 2) 가상지시는 `/map`·`/link-execute` 로
 * 실테이블(EVDM_TPDPOPDailyWork/Worker · 생산계획)에 이관되지 않는다.
 *
 * 왜 저장소 층에서 막나 — DTO 는 `virtOrderSeq` 만 받고 FactUnit 은 두 저장소가 지시 헤더에서
 * 읽는다. 컨트롤러·서비스는 FactUnit 을 모른다. 따라서 헤더를 읽은 **직후, 어떤 DML 보다 앞**이
 * 유일한 차단 지점이다. 환경변수 게이트(POP_VIRT_MAPPING/PLANLINK_WRITE_ENABLED)는 사업부별이
 * 아니라 전역이므로 FE/ATT 를 위해 열면 CP 도 같이 열린다 — 그 구멍을 이 규칙이 막는다.
 *
 * 이 스펙은 `mssql` 을 mock 해 발행 문장을 수집한다(savework-shape 스펙과 같은 방식). 단언은 둘이다:
 *   ① CP 지시 → ForbiddenException, 헤더 SELECT 뒤에 **쓰기 문장 0건**
 *   ② 비CP(ATT 4) 지시 → 차단이 발화하지 않고 다음 검증 단계로 진행(= 기존 동작 불변)
 */
import { ForbiddenException } from '@nestjs/common';
import * as sql from 'mssql';
import { PopVirtWorkEntryProcRepository } from 'src/api/at/pop-virt-work-entry/pop-virt-work-entry.proc.repository';
import { PopVirtPlanLinkRepository } from 'src/api/at/pop-virt-work-entry/pop-virt-plan-link.repository';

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

type Event = { sql: string };
let log: Event[] = [];
let headerFactUnit = 2;

function routeRecordset(text: string): { recordset: Record<string, unknown>[]; rowsAffected: number[] } {
  const t = text.replace(/\s+/g, ' ');
  // 두 저장소의 지시 헤더 SELECT — Status 1(OPEN) + 주입된 FactUnit
  if (/SELECT Status, FactUnit FROM EVDM_TPDPOPVirtWorkOrder/.test(t))
    return { recordset: [{ Status: 1, FactUnit: headerFactUnit }], rowsAffected: [1] };
  if (/SELECT FactUnit, ModelSeq, SerialNo, TemplateSeq, Status FROM EVDM_TPDPOPVirtWorkOrder/.test(t))
    return {
      recordset: [{ FactUnit: headerFactUnit, ModelSeq: 1, SerialNo: '0001', TemplateSeq: 75, Status: 1 }],
      rowsAffected: [1],
    };
  // 차단이 발화하지 않았을 때 도달하는 다음 단계 — 빈 결과로 BadRequest 를 유도한다
  return { recordset: [], rowsAffected: [0] };
}

function installMocks(): { tx: { begin: jest.Mock; commit: jest.Mock; rollback: jest.Mock } } {
  log = [];
  const tx = {
    begin: jest.fn(async () => undefined),
    commit: jest.fn(async () => undefined),
    rollback: jest.fn(async () => undefined),
  };
  (sql.Transaction as unknown as jest.Mock).mockReset();
  (sql.Transaction as unknown as jest.Mock).mockImplementation(() => tx);
  (sql.Request as unknown as jest.Mock).mockReset();
  (sql.Request as unknown as jest.Mock).mockImplementation(() => {
    const req = {
      input: jest.fn(() => req),
      query: jest.fn(async (text: string) => {
        log.push({ sql: text });
        return routeRecordset(text);
      }),
    };
    return req;
  });
  return { tx };
}

function fakeLogger() {
  return { setContext: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
}

function newRepos(): { proc: PopVirtWorkEntryProcRepository; link: PopVirtPlanLinkRepository } {
  const mssql = {
    getPool: jest.fn(() => ({}) as never),
    // linkExecute 는 트랜잭션 밖 선조회에 this.mssql.request() 를 쓴다 — 같은 Request mock 으로 라우팅
    request: jest.fn(() => new (sql.Request as unknown as new () => unknown)() as never),
  };
  const proc = new PopVirtWorkEntryProcRepository(mssql as never, fakeLogger() as never);
  const link = new PopVirtPlanLinkRepository(mssql as never, proc, fakeLogger() as never);
  return { proc, link };
}

function writeStatements(): string[] {
  return log
    .map((e) => e.sql.replace(/\s+/g, ' ').trim())
    .filter((t) => /^(INSERT|UPDATE|DELETE|EXEC|MERGE)\b/i.test(t) || /\b(INSERT|UPDATE|DELETE|MERGE)\s+(INTO\s+)?EVDM_/i.test(t));
}

describe('사용자 결정 ⑦ — CP(FactUnit 2) 가상지시 실테이블 매핑 잠금', () => {
  beforeEach(() => {
    headerFactUnit = 2;
  });

  it('executeMapWithin: CP 지시는 ForbiddenException, 헤더 조회 뒤 쓰기 문장 0건', async () => {
    const { tx } = installMocks();
    const { proc } = newRepos();
    await expect(
      proc.executeMapWithin(tx as never, { virtOrderSeq: 1, popProcSeq: 1, prodPlanSeq: 1 } as never),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(log.length).toBe(1); // 헤더 SELECT 하나뿐 — 계획 전개행 조회조차 하지 않는다
    expect(writeStatements()).toEqual([]);
  });

  it('executeMapWithin: 비CP(ATT 4) 지시는 차단이 발화하지 않고 다음 검증으로 간다(기존 동작 불변)', async () => {
    headerFactUnit = 4;
    const { tx } = installMocks();
    const { proc } = newRepos();
    const err = await proc
      .executeMapWithin(tx as never, { virtOrderSeq: 1, popProcSeq: 1, prodPlanSeq: 1 } as never)
      .catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(ForbiddenException);
    expect(log.length).toBeGreaterThan(1); // 계획 전개행 조회까지 진행됐다
  });

  it('linkExecute: CP 지시는 ForbiddenException, 트랜잭션 시작 전에 멈춘다', async () => {
    const { tx } = installMocks();
    const { link } = newRepos();
    await expect(
      link.linkExecute(
        { virtOrderSeq: 1, itemSeq: 1, prodQty: 1, srtDate: '20260901', endDate: '20260902' } as never,
        603,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.begin).not.toHaveBeenCalled();
    expect(writeStatements()).toEqual([]);
  });

  it('linkExecute: 비CP(ATT 4) 지시는 차단이 발화하지 않는다(기존 동작 불변)', async () => {
    headerFactUnit = 4;
    installMocks();
    const { link } = newRepos();
    const err = await link
      .linkExecute(
        { virtOrderSeq: 1, itemSeq: 1, prodQty: 1, srtDate: '20260901', endDate: '20260902' } as never,
        603,
      )
      .catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(ForbiddenException);
  });
});

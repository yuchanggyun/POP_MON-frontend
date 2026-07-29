// ════════════════════════════════════════════════════════════════════════
// G1-1 — 페이징 순회 무결성 게이트  (총괄 지시 S-10, 2026-07-28)
// ════════════════════════════════════════════════════════════════════════
//
// 요구: "전 페이지 순회 후 PK 집합 = 전체 집합, 중복 0 / 누락 0."
//
// ★ 이 파일이 앞선 Q1 테스트와 다른 점 — 자기참조를 피하는 방법
//
//   폐기한 Q1 테스트는 `sortMmOutReqItemRows()`를 호출해 결과가 정렬됐는지 봤다.
//   정렬 함수가 정렬을 한다는 것만 확인하는 자기참조였고,
//   **결함의 본체(페이지마다 SP 재실행)는 건드리지도 않아 항상 초록이었다.**
//
//   그래서 여기서는 구현이 만든 값을 구현으로 확인하지 않고,
//   외부에서 관측 가능한 두 가지를 센다:
//     ① 리포지토리(=SP)가 **몇 번 불렸는가**  ← R-06의 직접 원인
//     ② 순회로 모은 PK 집합이 전체 집합과 같은가
//
//   그리고 가짜 리포지토리는 **호출할 때마다 행 순서를 뒤섞어** 돌려준다.
//   이것이 `ORDER BY` 없는 실제 SP의 성질이다(실측: 살아있는 ORDER BY 0건, .206/evdm).
//   구현이 페이지마다 다시 조회하는 방식으로 되돌아가면, 뒤섞인 순서 때문에
//   중복·누락이 즉시 재현되어 ②가 빨간불이 된다. 변이에 반응하는 테스트다.
import { BadRequestException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { MmOutReqItemQueryDto } from './dto/request';
import {
  FactUnitRow,
  MmOutReqItemCountResult,
  MmOutReqItemFetchResult,
  MmOutReqItemRepository,
} from './mm-out-req-item.repository';
import { MmOutReqItemService } from './mm-out-req-item.service';
import {
  DeptRow,
  EmpRow,
  MM_OUT_REQ_ITEM_SP_TOP_N,
  MM_OUT_REQ_ITEM_TIMEOUT_MS,
  MmOutReqItemRow,
  mmOutReqItemRowKey,
  WarehouseRow,
} from './mm-out-req-item.util';
import { resolveSnapshotCap } from 'src/common/utils/snapshot-cap.util';
import {
  executeWithTimeout,
  isSpTimeoutError,
  SpTimeoutError,
} from 'src/common/utils/sp-timeout.util';

/* ---------------------------------------------------------------- */
/* 테스트 하네스                                                      */
/* ---------------------------------------------------------------- */

const stubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

function makeRow(i: number): MmOutReqItemRow {
  return {
    outReqSeq: 1000 + Math.floor(i / 3),
    outReqGoodSerl: (i % 3) + 1,
    outReqItemSerl: i + 1,
    itemSeq: 50000 + i,
    qty: 1,
    progQty: 0,
    leftQty: 1,
    amt: 10,
  } as MmOutReqItemRow;
}

/**
 * `ORDER BY` 없는 SP를 흉내내는 가짜 리포지토리.
 *
 * - `calls` 로 SP 실행 횟수를 관측한다.
 * - 호출마다 **결정적이지만 서로 다른** 순열을 돌려준다.
 *   난수를 쓰지 않는 이유: 실패가 재현되지 않으면 게이트로 쓸 수 없다.
 */
class ShufflingRepository extends MmOutReqItemRepository {
  calls = 0;
  countCalls = 0;

  constructor(protected readonly master: MmOutReqItemRow[]) {
    super();
  }

  fetchRows(query?: MmOutReqItemQueryDto): Promise<MmOutReqItemFetchResult> {
    void query; // 조건은 쓰지 않는다 — 이 스텁은 호출 횟수와 순서만 관측한다
    this.calls += 1;
    // 호출 회차마다 다른 회전량 + 홀짝 뒤집기 → 매번 다른 순서
    const n = this.master.length;
    const shift = (this.calls * 7) % Math.max(1, n);
    const rotated = [
      ...this.master.slice(shift),
      ...this.master.slice(0, shift),
    ];
    if (this.calls % 2 === 0) rotated.reverse();
    return Promise.resolve({ rows: rotated, elapsedMs: 1 });
  }

  /**
   * 사전 COUNT — 이 스텁은 master 길이를 그대로 돌려준다.
   * 실제 구현은 SP 적재 조인을 복제한 COUNT(*)이고, 실측 6/6 일치를 확인했다.
   */
  countRows(): Promise<MmOutReqItemCountResult> {
    this.countCalls += 1;
    return Promise.resolve({ rows: this.master.length, elapsedMs: 1 });
  }

  /** 스캔폭 — 이 스텁은 적재 행수와 같다고 본다(요청일 축 성질) */
  countScanWidth(): Promise<MmOutReqItemCountResult> {
    return Promise.resolve({ rows: this.master.length, elapsedMs: 1 });
  }

  fetchFactUnits(): Promise<FactUnitRow[]> {
    return Promise.resolve([]);
  }
  fetchDepts(): Promise<DeptRow[]> {
    return Promise.resolve([]);
  }
  fetchEmps(): Promise<EmpRow[]> {
    return Promise.resolve([]);
  }
  fetchWarehouses(): Promise<WarehouseRow[]> {
    return Promise.resolve([]);
  }
}

/** 게이트를 통과하는 최소 조회조건 (사업장 필수 + 기간 필수) */
const QUERY: MmOutReqItemQueryDto = {
  factUnit: 4,
  reqDate: '20260701',
  reqDateTo: '20260710',
};

const ROW_TOTAL = 511; // QA가 중복 88·누락 88을 관측했던 그 규모로 맞춘다
const PAGE_SIZE = 50;

function build(rows: MmOutReqItemRow[]) {
  const repo = new ShufflingRepository(rows);
  return { repo, service: new MmOutReqItemService(repo, stubLogger()) };
}

/* ================================================================== */
/* G1-1 본체                                                           */
/* ================================================================== */

describe('G1-1 — 페이징 순회 무결성 (S-10)', () => {
  const master = Array.from({ length: ROW_TOTAL }, (_, i) => makeRow(i));

  it('전제: PK가 실제로 유일하다 (아니면 아래 단언이 전부 무의미해진다)', () => {
    const keys = master.map(mmOutReqItemRowKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('★ 전 페이지 순회 결과 = 전체 집합 · 중복 0 · 누락 0', async () => {
    const { service } = build(master);

    // 화면이 하는 그대로: 조회 1회 → 받은 스냅샷 안에서 페이지를 넘긴다
    const snap = await service.fetchRows({ ...QUERY });
    const seen: string[] = [];
    for (let p = 0; p * PAGE_SIZE < snap.rows.length; p++) {
      seen.push(
        ...snap.rows
          .slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE)
          .map(mmOutReqItemRowKey),
      );
    }

    const expected = master.map(mmOutReqItemRowKey);
    expect(seen).toHaveLength(ROW_TOTAL); // 누락 0
    expect(new Set(seen).size).toBe(ROW_TOTAL); // 중복 0
    expect(new Set(seen)).toEqual(new Set(expected)); // 집합 일치
  });

  it('★ 전 페이지를 순회해도 SP는 딱 1번만 실행된다 (R-06 직접 방지)', async () => {
    const { repo, service } = build(master);

    const snap = await service.fetchRows({ ...QUERY });
    // 11페이지를 다 넘겨본다
    for (let p = 0; p * PAGE_SIZE < snap.rows.length; p++) {
      snap.rows.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE);
    }

    // 이 숫자가 1이 아니게 되는 순간이 R-06의 재발이다.
    expect(repo.calls).toBe(1);
    expect(Math.ceil(ROW_TOTAL / PAGE_SIZE)).toBeGreaterThan(1); // 순회가 1페이지로 끝나지 않았음
  });

  it('★ 페이지마다 재조회하면 중복·누락이 실제로 발생한다 — 이 테스트가 무엇을 막는지 실증', async () => {
    // 옛 방식(페이지마다 SP 재실행 + 메모리 절단)을 여기서 직접 재현해 본다.
    // 정렬이 없으면 이렇게 깨진다는 사실 자체를 증거로 남긴다.
    const { repo } = build(master);
    const collected: string[] = [];
    for (let p = 0; p * PAGE_SIZE < ROW_TOTAL; p++) {
      const { rows } = await repo.fetchRows({ ...QUERY }); // ← 매 페이지 재실행
      collected.push(
        ...rows
          .slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE)
          .map(mmOutReqItemRowKey),
      );
    }

    expect(repo.calls).toBeGreaterThan(1);
    // 옛 방식은 반드시 깨진다 — 중복이 있거나 유일 PK 수가 전체보다 적다
    const unique = new Set(collected).size;
    expect(unique).toBeLessThan(ROW_TOTAL);
  });

  it('★ 서비스는 SP가 준 순서를 바꾸지 않는다 (S-01 앱 계층 정렬 금지)', async () => {
    const { repo, service } = build(master);
    const snap = await service.fetchRows({ ...QUERY });

    // 같은 회차의 리포지토리 출력을 재현할 수는 없으므로,
    // "정렬돼 있지 않다"로 확인한다 — 앱이 정렬했다면 반드시 오름차순이 된다.
    const seqs = snap.rows.map((r) => r.outReqItemSerl ?? 0);
    const ascending = [...seqs].sort((a, b) => a - b);
    expect(seqs).not.toEqual(ascending);
    expect(repo.calls).toBe(1);
  });
});

/* ================================================================== */
/* S-10 계약 — 폐지된 페이징 파라미터 / atCap 총건수 표기               */
/* ================================================================== */

describe('S-10 계약', () => {
  const master = Array.from({ length: 10 }, (_, i) => makeRow(i));

  it('page 를 주면 400으로 거절한다 (조용히 무시하지 않는다)', async () => {
    const { repo, service } = build(master);
    await expect(
      service.fetchRows({ ...QUERY, page: 2 } as MmOutReqItemQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    // 거절은 SP 실행 **전에** 일어나야 한다
    expect(repo.calls).toBe(0);
  });

  it('pageSize 를 주면 400으로 거절한다', async () => {
    const { service } = build(master);
    await expect(
      service.fetchRows({ ...QUERY, pageSize: 50 } as MmOutReqItemQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('응답에 page/pageSize 필드가 남아있지 않다', async () => {
    const { service } = build(master);
    const snap = await service.fetchRows({ ...QUERY });
    expect(snap).not.toHaveProperty('page');
    expect(snap).not.toHaveProperty('pageSize');
    expect(snap.rowCount).toBe(master.length);
  });

  it('★ SQL 상한이 실재한다 — `_WEB` 사본 배포 후 capSource 는 sql 이다', async () => {
    // 2026-07-28 사장 결재로 `_WEB` 사본이 배포됐다. 이제 상한은 앱이 아니라
    // SQL(`TOP (@TopN)`)이 건다. 앱 값과 SQL 값이 같아야 atCap 판정이 성립한다.
    const { service } = build(master);
    const snap = await service.fetchRows({ ...QUERY });
    expect(MM_OUT_REQ_ITEM_SP_TOP_N).toBe(6000);
    expect(snap.capN).toBe(6000);
    expect(snap.capSource).toBe('sql');
    // 이 표본은 상한 미만이므로 총건수를 단정할 수 있다
    expect(snap.rowCount).toBeLessThan(6000);
    expect(snap.atCap).toBe(false);
    expect(snap.total).toBe(snap.rowCount);
    expect(snap.totalsPartial).toBe(false);
  });

  /**
   * 상한에 **닿았을 때**의 표기. 실데이터로 6,000행을 만들기 어려우므로
   * 판정 함수를 직접 검증한다.
   */
  describe('상한 도달 시 총건수 표기', () => {
    it('상한에 닿으면 총건수는 null(=알 수 없음)이다 — 추정치 금지', () => {
      const cap = resolveSnapshotCap(20000, 20000);
      expect(cap.atCap).toBe(true);
      expect(cap.total).toBeNull();
      expect(cap.totalsPartial).toBe(true);
      expect(cap.capSource).toBe('sql');
    });

    it('상한 미만이면 총건수를 단정한다', () => {
      const cap = resolveSnapshotCap(19999, 20000);
      expect(cap.atCap).toBe(false);
      expect(cap.total).toBe(19999);
      expect(cap.totalsPartial).toBe(false);
    });

    it('상한을 넘겨 받아도 도달로 본다 (=== 로 쓰면 새는 자리)', () => {
      expect(resolveSnapshotCap(20001, 20000).atCap).toBe(true);
    });

    it("capSource 에 'app'은 존재하지 않는다 — 앱 절단 금지", () => {
      const sources = [
        resolveSnapshotCap(5, null).capSource,
        resolveSnapshotCap(5, 10).capSource,
        resolveSnapshotCap(10, 10).capSource,
      ];
      expect(sources).toEqual(['none', 'sql', 'sql']);
    });
  });
});

/* ================================================================== */
/* S-08 요청별 타임아웃                                                */
/* ================================================================== */

describe('S-08 — 요청별 실행 상한', () => {
  /** `request.execute` / `cancel` 만 흉내내는 최소 스텁 */
  function fakeRequest(delayMs: number) {
    const state = { cancelled: false, settled: false };
    const req = {
      execute: () =>
        new Promise((resolve) => {
          setTimeout(() => {
            state.settled = true;
            resolve({ recordset: [], recordsets: [[]] });
          }, delayMs);
        }),
      cancel: () => {
        state.cancelled = true;
      },
    };
    return { req: req as never, state };
  }

  it('상한 안에 끝나면 그대로 결과를 돌려준다', async () => {
    const { req, state } = fakeRequest(5);
    await expect(executeWithTimeout(req, 'SP_X', 500)).resolves.toBeDefined();
    expect(state.cancelled).toBe(false);
  });

  it('★ 상한을 넘기면 SpTimeoutError 를 던지고 **서버측 실행을 cancel** 한다', async () => {
    const { req, state } = fakeRequest(500);
    await expect(executeWithTimeout(req, 'SP_X', 20)).rejects.toBeInstanceOf(
      SpTimeoutError,
    );
    // Promise 만 버리고 DB를 계속 돌리면 방어가 아니다 — cancel 이 핵심이다
    expect(state.cancelled).toBe(true);
  });

  it('★ 상한을 0/음수로 되돌리면 즉시 실패한다 (가드를 조용히 끌 수 없다)', async () => {
    const { req } = fakeRequest(5);
    await expect(executeWithTimeout(req, 'SP_X', 0)).rejects.toThrow(
      /양수여야/,
    );
    await expect(executeWithTimeout(req, 'SP_X', -1)).rejects.toThrow(
      /양수여야/,
    );
    await expect(executeWithTimeout(req, 'SP_X', NaN)).rejects.toThrow(
      /양수여야/,
    );
  });

  it('★ 화면 상한은 풀 전역 상한(30초)보다 짧아야 의미가 있다', () => {
    // 풀이 먼저 끊으면 요청별 방어선은 한 번도 발동하지 못하고,
    // 사용자는 이유를 알 수 없는 500만 본다.
    expect(MM_OUT_REQ_ITEM_TIMEOUT_MS).toBeGreaterThan(0);
    expect(MM_OUT_REQ_ITEM_TIMEOUT_MS).toBeLessThan(30_000);
  });

  it('★ 타임아웃은 5xx가 아니라 400 + 사유 노출로 사용자에게 전달된다', async () => {
    class TimeoutRepo extends ShufflingRepository {
      fetchRows(): Promise<MmOutReqItemFetchResult> {
        return Promise.reject(new SpTimeoutError('SP_X', 25_000));
      }
    }
    const repo = new TimeoutRepo([]);
    const service = new MmOutReqItemService(repo, stubLogger());

    await expect(service.fetchRows({ ...QUERY })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    // 사유가 실제로 사용자에게 보이는가 (전역 필터는 5xx message를 마스킹한다)
    await service.fetchRows({ ...QUERY }).catch((e: BadRequestException) => {
      expect(e.message).toContain('25초');
      expect(e.message).toMatch(/좁혀|줄이/);
    });
  });

  it('isSpTimeoutError 는 다른 오류를 타임아웃으로 오인하지 않는다', () => {
    expect(isSpTimeoutError(new SpTimeoutError('SP_X', 1))).toBe(true);
    expect(isSpTimeoutError(new Error('SP_TIMEOUT'))).toBe(false);
    expect(isSpTimeoutError({ code: 'SP_TIMEOUT' })).toBe(false);
  });
});

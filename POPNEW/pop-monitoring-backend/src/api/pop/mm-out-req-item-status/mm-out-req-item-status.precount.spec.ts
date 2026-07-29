// ════════════════════════════════════════════════════════════════════════
// G1-2b — 사전 COUNT 게이트 (2003412 자재출고요청현황)
// ════════════════════════════════════════════════════════════════════════
//
// 이 화면은 2002757보다 방어가 얇았다:
//   · 기간 상한이 사업장 구분 없이 31일 단일값
//   · 생산사업장 필수도 아님(전사업장 조회가 그냥 통과)
// 그래서 기간 검사만으로는 사실상 아무것도 막히지 않는다.
//   실측: 2026-07 전사업장 31일 = 36,679행 → 회귀식 ≒106초 (실행상한 25초)
// 아래 시험은 그 구멍이 실제로 닫혔는지를 **SP 호출 횟수**로 확인한다.
import { BadRequestException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { MmOutReqItemStatusQueryDto } from './dto/request';
import {
  MM_OUT_REQ_ITEM_STATUS_COUNT_SQL,
  MM_OUT_REQ_ITEM_STATUS_COUNT_TIMEOUT_MS,
} from './mm-out-req-item-status.count.util';
import {
  FactUnitRow,
  MmOutReqItemStatusCountResult,
  MmOutReqItemStatusFetchResult,
  MmOutReqItemStatusRepository,
} from './mm-out-req-item-status.repository';
import { MmOutReqItemStatusService } from './mm-out-req-item-status.service';
import {
  MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ,
  MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS,
  MmOutReqItemStatusRow,
} from './mm-out-req-item-status.util';
import { MM_OUT_REQ_ITEM_STATUS_COST } from './mm-out-req-item-status.cost-model';
import { MM_OUT_REQ_ITEM_COST } from '../mm-out-req-item/mm-out-req-item.cost-model';
import { SpTimeoutError } from 'src/common/utils/sp-timeout.util';

const stubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

class CountingRepo extends MmOutReqItemStatusRepository {
  spCalls = 0;
  countCalls = 0;
  countError: unknown = null;

  constructor(private readonly countedRows: number) {
    super();
  }

  countRows(): Promise<MmOutReqItemStatusCountResult> {
    this.countCalls += 1;
    // Error 가 아닌 값이 올라와도 게이트가 열리지 않는지 본다 —
    // 실패 경로를 Error 로만 시험하면 '예상 못한 값'에 대한 동작을 못 본다.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    if (this.countError) return Promise.reject(this.countError);
    return Promise.resolve({ rows: this.countedRows, elapsedMs: 12 });
  }

  fetchRows(): Promise<MmOutReqItemStatusFetchResult> {
    this.spCalls += 1;
    return Promise.resolve({
      rows: [{ workOrderNo: 'X' } as MmOutReqItemStatusRow],
      elapsedMs: 5,
    });
  }

  fetchFactUnits(): Promise<FactUnitRow[]> {
    return Promise.resolve([]);
  }
}

const build = (rows: number) => {
  const repo = new CountingRepo(rows);
  return { repo, service: new MmOutReqItemStatusService(repo, stubLogger()) };
};

const OK_QUERY: MmOutReqItemStatusQueryDto = {
  reqDate: '20260701',
  reqDateTo: '20260707',
};

describe('G1-2b 사전 COUNT 게이트 (2003412)', () => {
  it('★ 전사업장 31일 실측 규모(36,679행)는 **통과한다** — 실제로 8.3초에 끝나기 때문', async () => {
    // R04 1차판은 이 조회를 400으로 막고 "약 107초 걸린다"고 안내했다.
    // 실측은 8.3~9.7초였다(QA Q2). 2757 회귀식을 이 화면에 가져다 쓴 탓이다.
    // 지금은 이 화면 자체 모델(고정비 지배)을 쓰므로 통과가 맞다.
    const { repo, service } = build(36_679);
    await expect(
      service.fetchRows({ reqDate: '20260701', reqDateTo: '20260731' }),
    ).resolves.toBeDefined();
    expect(repo.spCalls).toBe(1);
  });

  it('★ 기간상한 31일 안의 최악 실측(69,638행)도 통과한다 — 실측 11.4초', async () => {
    const { service } = build(69_638);
    await expect(
      service.fetchRows({ reqDate: '20260201', reqDateTo: '20260228' }),
    ).resolves.toBeDefined();
  });

  it('★ 검증 범위를 벗어나면 막는다 — 이 게이트는 시간예측기가 아니라 구간 감시기다', async () => {
    // 오늘 데이터로는 발동하지 않는다(최악 69,638 = 예산의 58%). 그게 정상이다.
    // 데이터가 자라 측정 구간 밖으로 나가면 **우리가 그 사실을 알아야** 한다.
    const { repo, service } = build(MM_OUT_REQ_ITEM_STATUS_COST.budget + 1);
    await expect(
      service.fetchRows({ reqDate: '20260701', reqDateTo: '20260731' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.spCalls).toBe(0);
  });

  it('예산 이내면 통과하고 SP는 딱 1번', async () => {
    const { repo, service } = build(MM_OUT_REQ_ITEM_STATUS_COST.budget);
    const snap = await service.fetchRows({ ...OK_QUERY });
    expect(repo.spCalls).toBe(1);
    expect(snap.rowCount).toBe(1);
  });

  it('경계 — 예산 = 통과 / 예산+1 = 차단', async () => {
    const pass = build(MM_OUT_REQ_ITEM_STATUS_COST.budget);
    await expect(
      pass.service.fetchRows({ ...OK_QUERY }),
    ).resolves.toBeDefined();
    const block = build(MM_OUT_REQ_ITEM_STATUS_COST.budget + 1);
    await expect(
      block.service.fetchRows({ ...OK_QUERY }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(block.repo.spCalls).toBe(0);
  });

  it('기간 상한 위반은 COUNT 이전에 걸러진다 (싼 검사 먼저)', async () => {
    const { repo, service } = build(10);
    await expect(
      service.fetchRows({ reqDate: '20260101', reqDateTo: '20260630' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.countCalls).toBe(0);
  });

  it('폐지된 page 파라미터는 COUNT 이전에 걸러진다 (S-10)', async () => {
    const { repo, service } = build(10);
    await expect(
      service.fetchRows({
        ...OK_QUERY,
        page: 2,
      } as MmOutReqItemStatusQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.countCalls).toBe(0);
  });

  it('★ COUNT 타임아웃은 400이 되고 SP는 실행되지 않는다 (fail-open 금지)', async () => {
    const { repo, service } = build(10);
    repo.countError = new SpTimeoutError(
      'mm-out-req-item-status.pre-count',
      MM_OUT_REQ_ITEM_STATUS_COUNT_TIMEOUT_MS,
    );
    await expect(service.fetchRows({ ...OK_QUERY })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repo.spCalls).toBe(0);
  });

  it('COUNT 일반 장애는 삼키지 않는다', async () => {
    const { repo, service } = build(10);
    const boom = new Error('DB connection reset');
    repo.countError = boom;
    await expect(service.fetchRows({ ...OK_QUERY })).rejects.toBe(boom);
    expect(repo.spCalls).toBe(0);
  });

  it('★ 차단 문구는 검증 범위 밖에서 **초를 말하지 않는다** (202초 거짓말 재발 방지)', async () => {
    const { service } = build(150_000); // 검증 범위(0~69,638) 밖
    const err = await service
      .fetchRows({ reqDate: '20260701', reqDateTo: '20260731' })
      .then(() => null)
      .catch((e: BadRequestException) => e);
    const msg = String((err as BadRequestException)?.message ?? '');
    expect(msg).toContain('150,000');
    expect(msg).toContain('검증된 범위');
    expect(msg).toContain('생산사업장·작업지시번호');
    // ★ 이 줄이 R04 1차판의 결함을 직접 막는다
    expect(msg).not.toMatch(/\d+초/);
    // 이 화면에 없는 조회조건을 안내하면 사용자는 찾다가 못 찾는다
    expect(msg).not.toContain('자재명');
  });
});

describe('G1-2b 상수·SQL 교차 제약', () => {
  // ★ 폐기한 시험: `estimateSpSeconds(6000)*1000 < TIMEOUT_MS`
  //   구현의 모델로 구현을 확인하는 자기참조였다(QA R04 Q4). 실제 SP가 60초 걸려도 초록이었다.
  //   아래 두 건은 좌변이 **실측값**이라 자기참조가 아니다.

  it('★ 3412 모델은 개정 후 실측 4표본을 전부 과대 방향으로 덮는다', () => {
    // .206/evdm 2026-07-29 `_WEB` 사본 개정(힙 스캔 제거) 후 실측: [L, 실제ms]
    const SAMPLES: Array<[number, number]> = [
      [2_452, 1_265],
      [35_645, 4_249],
      [36_679, 4_840],
      [69_638, 7_681],
    ];
    for (const [l, actual] of SAMPLES) {
      const est = MM_OUT_REQ_ITEM_STATUS_COST.estimateMs(l);
      expect([`L=${l}`, est >= actual]).toEqual([`L=${l}`, true]);
    }
  });

  it('★ 3412 비용모델은 2757 계수를 그대로 쓰지 않는다', () => {
    // 두 화면의 비용 구조가 다르다는 사실을 고정한다.
    // (사본 개정으로 격차는 35배 → 약 2배로 줄었지만, 같아지면 안 된다)
    const a = MM_OUT_REQ_ITEM_COST.estimateMs(50_000);
    const b = MM_OUT_REQ_ITEM_STATUS_COST.estimateMs(50_000);
    expect(a).toBeGreaterThan(b * 1.5);
  });

  it('예산 120,000 은 실측 최대(69,638)보다 크고, 시간역산(213,829)보다 작다', () => {
    // 예산의 성격이 "시간 목표 역산"이 아니라 "측정 구간의 경계"임을 고정한다.
    expect(MM_OUT_REQ_ITEM_STATUS_COST.budget).toBeGreaterThan(69_638);
    expect(MM_OUT_REQ_ITEM_STATUS_COST.budget).toBeLessThan(213_829);
    expect(MM_OUT_REQ_ITEM_STATUS_COST.measuredRowRange[1]).toBe(69_638);
  });

  it('COUNT 상한은 본 조회 상한보다 짧다', () => {
    expect(MM_OUT_REQ_ITEM_STATUS_COUNT_TIMEOUT_MS).toBeLessThan(
      MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS,
    );
  });

  it('COUNT SQL 은 OPTION (RECOMPILE) 을 포함한다 (선택적 파라미터 방어선)', () => {
    // 이걸 지우면 @ReqDate 미지정 구간에서 COUNT 가 19.7초까지 간다(QA 실측).
    expect(MM_OUT_REQ_ITEM_STATUS_COUNT_SQL).toMatch(
      /OPTION\s*\(\s*RECOMPILE\s*\)/i,
    );
  });

  it('★ CompanySeq 는 리터럴 — 파라미터화하면 실행계획이 무너진다', () => {
    expect(MM_OUT_REQ_ITEM_STATUS_COUNT_SQL).not.toContain('@CompanySeq');
    expect(MM_OUT_REQ_ITEM_STATUS_COUNT_SQL).toContain(
      `M.CompanySeq = ${MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ}`,
    );
    expect(Number.isInteger(MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ)).toBe(true);
  });

  it('★ COUNT 파라미터는 SP 적재층에 **살아있는** 4개뿐이다', () => {
    // 3412 SP의 적재 WHERE는 대부분 주석 처리돼 있다(L749~819).
    // 주석 처리된 조건을 COUNT에 되살리면 SP보다 적게 세어 게이트가 뚫린다.
    const params = new Set(
      [...MM_OUT_REQ_ITEM_STATUS_COUNT_SQL.matchAll(/@([A-Za-z]\w*)/g)].map(
        (m) => m[1],
      ),
    );
    expect([...params].sort()).toEqual([
      'FactUnit',
      'ReqDate',
      'ReqDateTo',
      'WorkOrderNo',
    ]);
    // 2757에는 있지만 여기선 주석인 조건 — 되살아나면 이 단언이 깨진다
    expect(MM_OUT_REQ_ITEM_STATUS_COUNT_SQL).not.toContain('6044004');
  });
});

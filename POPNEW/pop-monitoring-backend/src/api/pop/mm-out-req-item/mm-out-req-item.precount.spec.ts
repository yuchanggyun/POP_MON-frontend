// ════════════════════════════════════════════════════════════════════════
// G1-2 — 사전 COUNT 게이트  (P1 대책, 2026-07-28)
// ════════════════════════════════════════════════════════════════════════
//
// [이 파일이 지키는 것]
//   "예산을 넘는 조회는 SP가 **실행되기 전에** 막힌다."
//
// [왜 기간 상한만으로는 안 됐는가]
//   사업장별 고정 기간 상한(FU=2 15일 등)은 상한을 **정확히 지킨** 조회가
//   62.6초·84.8초로 타임아웃나면서 무너졌다(R02 R1). 밀도가 월·사업장별로 213배
//   흔들려 어떤 표본으로 상수를 잡아도 다른 구간에서 빗나간다.
//   → 추정을 그만두고 **실제로 센다**.
//
// [자기참조를 피하는 방법 — QA가 R02에서 지적한 그 함정]
//   `floor(budget/density)*density <= budget` 같은 항등식을 단언하면 항상 초록이다.
//   그래서 여기서는 구현이 계산한 값을 구현으로 확인하지 않고,
//   **외부에서 관측되는 사실**만 센다:
//     ① SP(리포지토리 fetchRows)가 몇 번 불렸는가  ← 게이트가 실제로 막았는지의 증거
//     ② COUNT가 몇 번 불렸는가                     ← 게이트 순서(싼 검사 먼저)의 증거
//     ③ 던져진 예외의 타입                          ← 500 누출 여부
//   게이트를 지우면 ①이 0→1이 되어 즉시 빨간불이 된다. 변이에 반응한다.
import { BadRequestException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { MmOutReqItemQueryDto } from './dto/request';
import {
  MM_OUT_REQ_ITEM_COUNT_SQL,
  MM_OUT_REQ_ITEM_COUNT_TIMEOUT_MS,
  MM_OUT_REQ_ITEM_SCAN_WIDTH_SQL,
} from './mm-out-req-item.count.util';
import { MM_OUT_REQ_ITEM_COST } from './mm-out-req-item.cost-model';
import { judgeRowBudget } from 'src/common/utils/row-budget.util';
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
  MM_OUT_REQ_ITEM_COMPANY_SEQ,
  MM_OUT_REQ_ITEM_TIMEOUT_MS,
  MmOutReqItemRow,
  WarehouseRow,
} from './mm-out-req-item.util';
import { SpTimeoutError } from 'src/common/utils/sp-timeout.util';

const stubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

/**
 * 관측용 리포지토리.
 * COUNT가 돌려줄 행수를 시험이 정하고, SP 호출 여부를 센다.
 */
class CountingRepo extends MmOutReqItemRepository {
  spCalls = 0;
  countCalls = 0;
  widthCalls = 0;
  /** 작업일 축 재현용 — 적재는 적은데 스캔폭이 큰 상황 */
  scanWidth: number | null = null;
  widthError: unknown = null;
  /** COUNT 대신 던질 예외 (타임아웃/장애 시나리오용) */
  countError: unknown = null;

  constructor(private readonly countedRows: number) {
    super();
  }

  countRows(): Promise<MmOutReqItemCountResult> {
    this.countCalls += 1;

    // -- 여기서는 **Error가 아닌 값이 올라와도** 게이트가 열리지 않는지를 본다.
    //    실패 경로를 Error로만 시험하면 "예상 못한 값"에 대한 동작을 못 본다.
    // Error 가 아닌 값이 올라와도 게이트가 열리지 않는지 본다 —
    // 실패 경로를 Error 로만 시험하면 '예상 못한 값'에 대한 동작을 못 본다.

    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    if (this.countError) return Promise.reject(this.countError);
    return Promise.resolve({ rows: this.countedRows, elapsedMs: 12 });
  }

  /** 스캔폭 — 별도로 정하지 않으면 적재 행수와 같다고 본다(요청일 축 성질) */
  countScanWidth(): Promise<MmOutReqItemCountResult> {
    this.widthCalls += 1;
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    if (this.widthError) return Promise.reject(this.widthError);
    return Promise.resolve({
      rows: this.scanWidth ?? this.countedRows,
      elapsedMs: 8,
    });
  }

  fetchRows(): Promise<MmOutReqItemFetchResult> {
    this.spCalls += 1;
    // 게이트를 통과한 경우에만 여기 온다. 행 1건이면 충분하다 — 이 시험은 내용이 아니라
    // "여기까지 왔는가"를 본다.
    return Promise.resolve({
      rows: [{ outReqSeq: 1, outReqItemSerl: 1 } as MmOutReqItemRow],
      elapsedMs: 5,
    });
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

const build = (rows: number) => {
  const repo = new CountingRepo(rows);
  return { repo, service: new MmOutReqItemService(repo, stubLogger()) };
};

/**
 * 사업장·기간 게이트를 통과하는 최소 조건 — **두 축 모두**.
 *
 * ★ 이전 판은 요청일 1건뿐이었다. 그래서 "작업일 조회가 게이트 자체 비용 때문에
 *   영구 400" 이라는 기능 상실을 시험 28건·변이 10종이 전부 못 봤다(QA R04 Q1).
 *   Q1의 진짜 교훈은 9.9초가 아니라 **작업일 경로 시험이 0건이었다는 것**이다.
 */
const AXES = [
  {
    label: '요청일축',
    query: {
      factUnit: 4,
      reqDate: '20260701',
      reqDateTo: '20260710',
    } as MmOutReqItemQueryDto,
  },
  {
    label: '작업일축',
    query: {
      factUnit: 2,
      workDate: '20260701',
      workDateTo: '20260707',
    } as MmOutReqItemQueryDto,
  },
] as const;

/** 기존 시험 호환용 (요청일축) */
const OK_QUERY: MmOutReqItemQueryDto = AXES[0].query;

/* ================================================================== */
describe('G1-2 ① 게이트가 SP 실행 자체를 막는다', () => {
  it('★ 예산 초과 조회는 SP가 한 번도 실행되지 않는다', async () => {
    const { repo, service } = build(MM_OUT_REQ_ITEM_COST.budget + 1);

    await expect(service.fetchRows({ ...OK_QUERY })).rejects.toBeInstanceOf(
      BadRequestException,
    );

    // ★ 이 두 줄이 이 파일의 존재 이유다.
    //   게이트를 지우면 spCalls 가 1이 되어 빨간불이 된다.
    expect(repo.countCalls).toBe(1);
    expect(repo.spCalls).toBe(0);
  });

  it('예산 이내 조회는 정상 통과하고 SP가 딱 1번 실행된다', async () => {
    const { repo, service } = build(MM_OUT_REQ_ITEM_COST.budget);

    const snap = await service.fetchRows({ ...OK_QUERY });

    expect(repo.countCalls).toBe(1);
    expect(repo.spCalls).toBe(1);
    expect(snap.rowCount).toBe(1);
  });

  it('경계값 — 예산 정확히 = 통과 / 예산 +1 = 차단 (비교연산자 고정)', async () => {
    const pass = build(MM_OUT_REQ_ITEM_COST.budget);
    await expect(
      pass.service.fetchRows({ ...OK_QUERY }),
    ).resolves.toBeDefined();

    const block = build(MM_OUT_REQ_ITEM_COST.budget + 1);
    await expect(
      block.service.fetchRows({ ...OK_QUERY }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(block.repo.spCalls).toBe(0);
  });

  it('★ 26,658행(옛 88.6초짜리)은 이제 **통과한다** — 사본 개정 후 5.8초', async () => {
    // R05 까지는 이 조회를 막았다. `_WEB` 사본에서 힙 스캔과 상관 서브쿼리를 걷어낸 뒤
    // 실측 5,775ms 로 떨어졌으므로 막는 것이 오히려 오답이 된다.
    // 모델을 재측정하지 않고 옛 계수(4.0×L)를 두면 "약 108초"로 보고 계속 막는다 —
    // 그게 QA Q2 에서 3412 에 저지른 실수의 2757 판이다.
    const { repo, service } = build(26_658);
    await expect(service.fetchRows({ ...OK_QUERY })).resolves.toBeDefined();
    expect(repo.spCalls).toBe(1);
  });

  it('예산(50,000)을 넘는 규모는 여전히 차단된다', async () => {
    const { repo, service } = build(MM_OUT_REQ_ITEM_COST.budget + 1);
    await expect(service.fetchRows({ ...OK_QUERY })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repo.spCalls).toBe(0);
  });
});

/* ================================================================== */
describe.each(AXES)(
  'G1-2 ①b 게이트는 조회 축과 무관하게 동작한다 — $label',
  ({ query }) => {
    // ★ 이전 판은 요청일 축만 시험했다. 그래서 작업일 축이 통째로 막혀 있는데도
    //   시험 28건·변이 10종이 전부 초록이었다(QA R04 Q1).
    it('예산 초과면 SP 미실행', async () => {
      const { repo, service } = build(MM_OUT_REQ_ITEM_COST.budget + 1);
      await expect(service.fetchRows({ ...query })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repo.countCalls).toBe(1);
      expect(repo.spCalls).toBe(0);
    });

    it('예산 이내면 통과하고 SP는 딱 1번', async () => {
      const { repo, service } = build(100);
      await expect(service.fetchRows({ ...query })).resolves.toBeDefined();
      expect(repo.spCalls).toBe(1);
    });

    it('COUNT 타임아웃은 400 (fail-open 아님)', async () => {
      const { repo, service } = build(100);
      repo.countError = new SpTimeoutError(
        'pre-count',
        MM_OUT_REQ_ITEM_COUNT_TIMEOUT_MS,
      );
      await expect(service.fetchRows({ ...query })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repo.spCalls).toBe(0);
    });
  },
);

describe('G1-2 ①c 스캔폭이 큰 조회는 행수가 적어도 막힌다 (작업일 축)', () => {
  it('★ 적재 100행 · 스캔폭 500만 → 시간 축에서 차단, SP 미실행', async () => {
    const { repo, service } = build(100);
    repo.scanWidth = 5_000_000; // 1,500 + 400 + 37,500 = 39,400ms > 25,000
    await expect(
      service.fetchRows({ ...AXES[1].query }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.widthCalls).toBe(1);
    expect(repo.spCalls).toBe(0);
  });

  it('행 예산을 이미 넘었으면 스캔폭은 재지 않는다 (싼 검사 먼저)', async () => {
    const { repo, service } = build(MM_OUT_REQ_ITEM_COST.budget + 1);
    await expect(
      service.fetchRows({ ...AXES[0].query }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.widthCalls).toBe(0);
  });

  it('스캔폭 측정 실패도 fail-open 되지 않는다', async () => {
    const { repo, service } = build(100);
    repo.widthError = new SpTimeoutError('scan-width', 2_000);
    await expect(
      service.fetchRows({ ...AXES[0].query }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.spCalls).toBe(0);
  });
});

/* ================================================================== */
describe('G1-2 ② 게이트 순서 — 싼 검사가 먼저다', () => {
  it('생산사업장 미선택이면 COUNT조차 돌지 않는다', async () => {
    const { repo, service } = build(10);
    await expect(
      service.fetchRows({
        reqDate: '20260701',
        reqDateTo: '20260710',
      } as MmOutReqItemQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.countCalls).toBe(0);
    expect(repo.spCalls).toBe(0);
  });

  it('기간 미입력이면 COUNT조차 돌지 않는다', async () => {
    const { repo, service } = build(10);
    await expect(
      service.fetchRows({ factUnit: 4 } as MmOutReqItemQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.countCalls).toBe(0);
  });

  it('폐지된 page 파라미터는 COUNT 이전에 걸러진다 (S-10)', async () => {
    const { repo, service } = build(10);
    await expect(
      service.fetchRows({ ...OK_QUERY, page: 2 } as MmOutReqItemQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.countCalls).toBe(0);
  });
});

/* ================================================================== */
describe('G1-2 ③ COUNT 자체가 실패했을 때 — 열지 않고 막는다', () => {
  it('★ COUNT 타임아웃은 400으로 바뀌고, SP는 실행되지 않는다', async () => {
    const { repo, service } = build(10);
    repo.countError = new SpTimeoutError(
      'mm-out-req-item.pre-count',
      MM_OUT_REQ_ITEM_COUNT_TIMEOUT_MS,
    );

    // 500이면 전역 예외필터가 message를 마스킹해 사용자는 이유를 못 본다.
    await expect(service.fetchRows({ ...OK_QUERY })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    // ★ "COUNT가 실패했으니 일단 통과시키자"는 fail-open 이 되면 여기가 1이 된다.
    expect(repo.spCalls).toBe(0);
  });

  it('COUNT의 일반 장애는 삼키지 않고 그대로 올린다 (조용한 fail-open 금지)', async () => {
    const { repo, service } = build(10);
    const boom = new Error('DB connection reset');
    repo.countError = boom;

    await expect(service.fetchRows({ ...OK_QUERY })).rejects.toBe(boom);
    expect(repo.spCalls).toBe(0);
  });
});

/* ================================================================== */
describe('G1-2 ④ 차단 메시지는 무엇을 하면 되는지 알려준다', () => {
  it('★ 행 축 차단은 항상 검증 범위 밖이다 — 그래서 초를 말하지 않는다', async () => {
    // 2757은 예산(50,000) > 검증범위 상한(36,679) 이라, 행 축이 걸리는 시점은
    // 반드시 "측정해 본 적 없는 규모"다. 그 구간에서 초를 말하면 그게 외삽이고,
    // 3412에서 "약 202초"라는 거짓말을 만든 바로 그 동작이다(QA R04 Q2).
    const rows = MM_OUT_REQ_ITEM_COST.budget + 10_000;
    const { service } = build(rows);

    const err = await service
      .fetchRows({ ...OK_QUERY })
      .then(() => null)
      .catch((e: BadRequestException) => e);

    const msg = String((err as BadRequestException)?.message ?? '');
    expect(msg).toContain(rows.toLocaleString('ko-KR')); // 규모를 숫자로 알려준다
    expect(msg).toContain('검증된 범위');
    expect(msg).toMatch(/\d+분의 1/); // 얼마나 줄여야 하는지
    expect(msg).not.toMatch(/\d+초/); // ★ 외삽한 초는 말하지 않는다
  });

  it('★ 시간 축 차단은 검증 범위 안이므로 초를 말한다 (작업일 축 실제 사례)', async () => {
    // 실측: FU=2 작업일 7일 → L=1,797 · W=6,140,131 · SP 34,950ms (사본 개정 후에도 25초 초과)
    const built = build(1_797);
    built.repo.scanWidth = 6_140_131;

    const err = await built.service
      .fetchRows({ ...AXES[1].query })
      .then(() => null)
      .catch((e: BadRequestException) => e);

    const msg = String((err as BadRequestException)?.message ?? '');
    expect(msg).toMatch(/\d+초/); // 왜 못 하는지(시간)
    expect(msg).toContain('훑어야 하는 범위'); // 행수가 적은데 왜 막히는지
    expect(built.repo.spCalls).toBe(0);
  });

  it('통과한 경우에는 메시지를 만들지 않는다', () => {
    const v = judgeRowBudget(100, MM_OUT_REQ_ITEM_COST, '조건');
    expect(v.overBudget).toBe(false);
    expect(v.message).toBeUndefined();
  });

  it('★ 검증 범위 밖에서는 초를 말하지 않는다 (202초 거짓말 재발 방지)', () => {
    const hi = MM_OUT_REQ_ITEM_COST.measuredRowRange[1];
    const v = judgeRowBudget(hi * 10, MM_OUT_REQ_ITEM_COST, '조건');
    expect(v.overBudget).toBe(true);
    expect(v.inMeasuredRange).toBe(false);
    expect(v.message).toContain('검증된 범위');
    expect(v.message).not.toMatch(/\d+초/);
  });

  it('★ 판정부는 NaN·음수를 통과시키지 않고 던진다 (QA Q6 fail-open)', () => {
    // NaN 은 `NaN > budget` 이 false 라 조용히 통과한다 — 가장 위험한 통과다.
    expect(() => judgeRowBudget(NaN, MM_OUT_REQ_ITEM_COST, 'x')).toThrow();
    expect(() => judgeRowBudget(-1, MM_OUT_REQ_ITEM_COST, 'x')).toThrow();
    expect(() => judgeRowBudget(Infinity, MM_OUT_REQ_ITEM_COST, 'x')).toThrow();
    expect(() => judgeRowBudget(10, MM_OUT_REQ_ITEM_COST, 'x', NaN)).toThrow();
  });
});

/* ================================================================== */
describe('G1-2 ⑤ 상수들이 서로 모순되지 않는가 (교차 제약)', () => {
  // 아래 둘은 **서로 다른 파일에서 독립적으로 정해진 상수**다.
  // 한쪽만 바꾸면 게이트가 무의미해지거나 과도해진다. 그 어긋남을 여기서 잡는다.
  // ★ 폐기: `estimateSpSeconds(6000)*1000 < TIMEOUT_MS`
  //   구현의 모델로 구현을 확인하는 자기참조였다(QA R04 Q4).
  //   그리고 "COUNT 실측 최대 500ms" 는 요청일 축 표본만 본 거짓 전제였다(실측 9,939ms).
  //   아래는 좌변이 **실측값**이라 자기참조가 아니다.

  it('★ 2757 모델은 개정 후 실측 16표본을 전부 과대 방향으로 덮는다', () => {
    // 좌변이 모델, 우변이 **실측값**이라 자기참조가 아니다.
    // 게이트에서 중요한 것은 정확도가 아니라 **틀리는 방향**이다 — 과소예측이면 못 막는다.
    // .206/evdm 2026-07-29 (사본 개정 후) 실측: [L, W, 실제ms]
    const SAMPLES: Array<[number, number, number]> = [
      [15_667, 15_667, 4_438],
      [12_823, 6_140_131, 37_254],
      [14_599, 14_599, 4_105],
      [0, 1_817_947, 10_189],
      [2_452, 2_452, 2_081],
      [2_422, 614_176, 5_366],
      [120, 120, 624],
      [120, 90_092, 1_026],
      [3_297, 3_297, 1_635],
      [3_297, 584_348, 4_514],
      [0, 0, 203],
      [0, 316_510, 1_831],
      [26_658, 26_658, 5_826],
      [5_741, 5_741, 3_004],
      [36_679, 36_679, 6_570],
      [35_645, 35_645, 6_040],
    ];
    for (const [l, w, actual] of SAMPLES) {
      const est = MM_OUT_REQ_ITEM_COST.estimateMs(l, w);
      expect([`L=${l} W=${w}`, est >= actual]).toEqual([`L=${l} W=${w}`, true]);
    }
  });

  it('★ 개정 전 계수를 되돌리면 정상 조회를 막게 된다 (회귀 방지)', () => {
    // 개정 전 `4.0×L` 이면 L=26,658 이 108초로 보인다. 실측은 5.8초다.
    // 이 단언이 깨지는 순간이 "5.8초 조회를 108초라 부르며 막는" 상태다.
    expect(MM_OUT_REQ_ITEM_COST.estimateMs(26_658, 26_658)).toBeLessThan(
      MM_OUT_REQ_ITEM_COST.timeBudgetMs,
    );
  });

  it('★ 스캔폭을 무시하면 작업일 축을 놓친다 — W 인자가 실제로 쓰인다', () => {
    // 적재 0행인데 스캔폭 181만인 조회. W 를 안 보면 5초로 보이고, 보면 15초다.
    const withoutW = MM_OUT_REQ_ITEM_COST.estimateMs(0);
    const withW = MM_OUT_REQ_ITEM_COST.estimateMs(0, 1_817_947);
    expect(withW).toBeGreaterThan(withoutW * 2);
  });

  it('★ 2757은 예산 > 검증범위 상한이다 — 행 축은 "미측정 구간 진입" 신호로만 쓴다', () => {
    // 실질 방어는 시간 축이 한다(작업일 축은 행수가 적어도 34.9초). 행 축은
    // "데이터가 측정해 본 적 없는 규모로 자랐다"를 알리는 감시기다.
    expect(MM_OUT_REQ_ITEM_COST.budget).toBeGreaterThan(
      MM_OUT_REQ_ITEM_COST.measuredRowRange[1],
    );
    // 예산만큼 조회해도(요청일 축 W=L) 시간 예산 안이어야 두 축이 모순되지 않는다
    expect(
      MM_OUT_REQ_ITEM_COST.estimateMs(
        MM_OUT_REQ_ITEM_COST.budget,
        MM_OUT_REQ_ITEM_COST.budget,
      ),
    ).toBeLessThan(MM_OUT_REQ_ITEM_COST.timeBudgetMs);
  });

  it('COUNT 상한은 본 조회 상한보다 짧다', () => {
    expect(MM_OUT_REQ_ITEM_COUNT_TIMEOUT_MS).toBeLessThan(
      MM_OUT_REQ_ITEM_TIMEOUT_MS,
    );
  });

  it('COUNT·스캔폭 SQL 은 둘 다 OPTION (RECOMPILE) 을 포함한다', () => {
    // 지우면 작업일 조회가 다시 상한을 넘어 전면 400 이 된다(QA Q1: 0행짜리도 9,830ms).
    expect(MM_OUT_REQ_ITEM_COUNT_SQL).toMatch(/OPTION\s*\(\s*RECOMPILE\s*\)/i);
    expect(MM_OUT_REQ_ITEM_SCAN_WIDTH_SQL).toMatch(
      /OPTION\s*\(\s*RECOMPILE\s*\)/i,
    );
  });

  it('COUNT SQL은 SP 적재 조인의 핵심 테이블을 빠짐없이 포함한다', () => {
    // 조인 하나가 통째로 빠지면 행수가 달라진다. 이름 수준에서라도 고정해 둔다.
    for (const t of [
      '_TPDMMOutReqM',
      '_TPDMMOutReqItem',
      '_TPDSFCWorkOrder',
      '_TPDMMOutReqGood',
      '_TPDMPSDailyProdPlan',
      'evdm_TPDModelFromTo',
      '_TPDMMOutReqItemOutCheck',
      'EVDM_TPDMMOutReqItemOutStop',
      '_TPJTWBS',
    ]) {
      expect(MM_OUT_REQ_ITEM_COUNT_SQL).toContain(t);
    }
    // 원본 적재 WHERE의 고정 조건 — 이게 빠지면 COUNT가 과대해진다
    expect(MM_OUT_REQ_ITEM_COUNT_SQL).toContain('M.UseType <> 6044004');
  });

  it('★ CompanySeq 는 리터럴이어야 한다 — 파라미터화하면 게이트가 90초짜리가 된다', () => {
    // 실측(.206/evdm, 2026-02 FU=3 / 35,645행 동일):
    //   리터럴 433ms · DECLARE 변수 91,281ms · sp_executesql 파라미터 91,347ms
    // 파라미터 스니핑으로도 메워지지 않았다. 정확도가 아니라 실행계획 문제다.
    // "일관성을 위해 파라미터로 바꾸자"는 선의의 변경을 여기서 막는다.
    expect(MM_OUT_REQ_ITEM_COUNT_SQL).not.toContain('@CompanySeq');
    expect(MM_OUT_REQ_ITEM_COUNT_SQL).toContain(
      `M.CompanySeq = ${MM_OUT_REQ_ITEM_COMPANY_SEQ}`,
    );
    // 리터럴로 SQL에 직접 들어가는 값이므로 정수임을 고정한다
    expect(Number.isInteger(MM_OUT_REQ_ITEM_COMPANY_SEQ)).toBe(true);
  });

  it('사전 COUNT가 실제로 파라미터로 받는 조회조건은 15개다 (누락 시 COUNT가 과대)', () => {
    const params = new Set(
      [...MM_OUT_REQ_ITEM_COUNT_SQL.matchAll(/@([A-Za-z]\w*)/g)].map(
        (m) => m[1],
      ),
    );
    expect([...params].sort()).toEqual(
      [
        'DeptSeq',
        'EmpSeq',
        'FactUnit',
        'IsReturn',
        'ModelFrom',
        'ModelTo',
        'OutReqNo',
        'ProdPlanNo',
        'ReqDate',
        'ReqDateTo',
        'UseType',
        'WorkCenterSeq',
        'WorkDate',
        'WorkDateTo',
        'WorkOrderNo',
      ].sort(),
    );
  });
});

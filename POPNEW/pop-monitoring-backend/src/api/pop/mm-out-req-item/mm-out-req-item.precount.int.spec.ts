// ════════════════════════════════════════════════════════════════════════
// G1-2c — 사전 COUNT **바인딩 계층** 실DB 시험  (QA R04 Q4 대응)
// ════════════════════════════════════════════════════════════════════════
//
// [왜 이 파일이 필요한가]
//   `precount.spec.ts` 28건은 전부 서비스 계층 스텁(`CountingRepo`)을 쓴다.
//   그 스텁의 `countRows()` 는 **`query` 인자를 아예 보지 않는다.**
//   그래서 COUNT 가 **올바른 값을 세는지**를 결정하는 유일한 코드 —
//   `ProcRepository.countRows()` 의 파라미터 바인딩 — 에 대한 시험이 0건이었다.
//
//   QA가 실증했다: 변이 2종을 넣고 전체 회귀 1,022건을 돌렸는데 **둘 다 통과**했다.
//     M-γ : COUNT 의 LIKE 이스케이프 제거 (본 조회와 비대칭 → 모집단 불일치)
//     M-ε : COUNT 의 `ReqDate` 바인딩을 `reqDateTo` 로 바꿔치기 (★과소추정 직행)
//   M-ε 는 게이트 전제 `R ≤ L` 을 정면으로 깨는 변이인데 아무 시험도 반응하지 않았다.
//
// [그래서 여기서는 실DB에 붙어 두 가지를 본다]
//   ① COUNT 가 조회조건을 **실제로 반영하는가** (조건을 좁히면 값이 줄어드는가)
//   ② COUNT(L) ≥ SP 반환행수(R) 가 실제 데이터에서 성립하는가
//
//   ①이 M-ε 를 잡는다. `ReqDate` 를 `reqDateTo` 로 바꿔치면 기간을 좁혔는데
//   값이 늘거나 그대로가 되어 단언이 깨진다.
//
// 조회 전용 — INSERT/UPDATE/DELETE·DDL 없음.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MmOutReqItemProcRepository } from './mm-out-req-item.proc.repository';
import type { MmOutReqItemQueryDto } from './dto/request';

jest.setTimeout(180_000);

const stubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('G1-2c 사전 COUNT 바인딩 (실DB)', () => {
  let app: INestApplication;
  let repo: MmOutReqItemProcRepository;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true })],
      providers: [
        MssqlService,
        MmOutReqItemProcRepository,
        { provide: PinoLogger, useValue: stubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(MmOutReqItemProcRepository);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    await app?.close();
  });

  const q = (o: Partial<MmOutReqItemQueryDto>): MmOutReqItemQueryDto =>
    ({
      factUnit: 4,
      reqDate: '20260701',
      reqDateTo: '20260731',
      ...o,
    }) as MmOutReqItemQueryDto;

  /* ---------------------------------------------------------------- */
  /* ① 조회조건이 COUNT에 실제로 반영되는가 (M-ε 를 잡는 시험)          */
  /* ---------------------------------------------------------------- */

  it('★ 기간을 좁히면 COUNT 가 줄어든다 — ReqDate/ReqDateTo 바인딩이 뒤바뀌면 깨진다', async () => {
    const wide = await repo.countRows(q({}));
    const narrow = await repo.countRows(
      q({ reqDate: '20260701', reqDateTo: '20260707' }),
    );

    expect(wide.rows).toBeGreaterThan(0); // 전제: 데이터가 있어야 시험이 의미 있다
    expect(narrow.rows).toBeGreaterThan(0);
    // ★ M-ε(ReqDate ← reqDateTo) 를 넣으면 두 조회가 같은 값이 되어 여기서 깨진다
    expect(narrow.rows).toBeLessThan(wide.rows);
  });

  it('★ 시작일만 뒤로 밀어도 COUNT 가 줄어든다 (ReqDate 단독 반영)', async () => {
    const a = await repo.countRows(q({ reqDate: '20260701' }));
    const b = await repo.countRows(q({ reqDate: '20260715' }));
    expect(b.rows).toBeLessThan(a.rows);
  });

  it('★ 종료일만 앞으로 당겨도 COUNT 가 줄어든다 (ReqDateTo 단독 반영)', async () => {
    const a = await repo.countRows(q({ reqDateTo: '20260731' }));
    const b = await repo.countRows(q({ reqDateTo: '20260715' }));
    expect(b.rows).toBeLessThan(a.rows);
  });

  it('사업장을 지정하면 전사업장보다 작다 (FactUnit 반영)', async () => {
    const all = await repo.countRows(q({ factUnit: 0 }));
    const one = await repo.countRows(q({ factUnit: 4 }));
    expect(one.rows).toBeGreaterThan(0);
    expect(one.rows).toBeLessThan(all.rows);
  });

  it('나머지 제한 조건들도 COUNT 를 늘리지 않는다 (전부 restrictive)', async () => {
    const base = await repo.countRows(q({}));
    const cases: Array<[string, Partial<MmOutReqItemQueryDto>]> = [
      ['outReqNo', { outReqNo: '2026' }],
      ['deptSeq', { deptSeq: 1 }],
      ['empSeq', { empSeq: 1 }],
      ['useType', { useType: 6044001 }],
      ['isReturn', { isReturn: '1' }],
      ['workOrderNo', { workOrderNo: 'AT' }],
      ['prodPlanNo', { prodPlanNo: 'P' }],
      ['workCenterSeq', { workCenterSeq: 16 }],
      ['modelFrom', { modelFrom: 1 }],
      ['modelTo', { modelTo: 999_999 }],
      ['workDate', { workDate: '20260701', workDateTo: '20260707' }],
    ];
    for (const [label, patch] of cases) {
      const r = await repo.countRows(q(patch));
      expect([label, r.rows <= base.rows]).toEqual([label, true]);
    }
  });

  it('★ LIKE 이스케이프가 COUNT 와 본 조회에서 동일하게 적용된다 (M-γ 방지)', async () => {
    // `%` 를 리터럴로 취급해야 한다. 이스케이프가 빠지면 와일드카드가 되어
    // COUNT 가 전체를 세고, 본 조회와 모집단이 어긋난다.
    const literal = await repo.countRows(q({ outReqNo: '%' }));
    const base = await repo.countRows(q({}));
    // '%' 로 시작하는 전표번호는 없으므로 0이어야 한다. 와일드카드면 base 와 같아진다.
    expect(literal.rows).toBe(0);
    expect(base.rows).toBeGreaterThan(0);
  });

  /* ---------------------------------------------------------------- */
  /* ② 게이트 전제 R ≤ L 이 실제 데이터에서 성립하는가                   */
  /* ---------------------------------------------------------------- */

  it('★ COUNT(L) ≥ SP 반환행수(R) — 게이트 전제', async () => {
    const cases: Array<Partial<MmOutReqItemQueryDto>> = [
      {},
      { reqDate: '20260701', reqDateTo: '20260707' },
      { itemName: 'HOSE' },
      { progStatus: 6036006 },
      { workCenterSeq: 16 },
    ];
    for (const patch of cases) {
      const query = q(patch);
      const l = await repo.countRows(query);
      const r = await repo.fetchRows(query);
      expect([JSON.stringify(patch), r.rows.length <= l.rows]).toEqual([
        JSON.stringify(patch),
        true,
      ]);
    }
  });

  /* ---------------------------------------------------------------- */
  /* ③ 작업일 축 — RECOMPILE 이 실제로 효과가 있는가 (QA Q1)            */
  /* ---------------------------------------------------------------- */

  it('★ 작업일만 준 조회도 COUNT 가 상한(5초) 안에 끝난다', async () => {
    // QA Q1: RECOMPILE 없이는 FU=2 작업일 1일(적재 0행)이 9,830ms 로 영구 400이었다.
    const r = await repo.countRows({
      factUnit: 2,
      workDate: '20260701',
      workDateTo: '20260707',
    } as MmOutReqItemQueryDto);
    expect(r.elapsedMs).toBeLessThan(5_000);
  });

  it('★ 작업일 축에서 스캔폭(W) 이 적재행수(L) 보다 훨씬 크다 — W 를 재는 이유', async () => {
    const query = {
      factUnit: 3,
      workDate: '20260701',
      workDateTo: '20260731',
    } as MmOutReqItemQueryDto;
    const l = await repo.countRows(query);
    const w = await repo.countScanWidth(query);
    // 적재는 0행에 가깝지만 스캔폭은 수십만~백만 행이다. 그게 11.6초의 정체다.
    expect(w.rows).toBeGreaterThan(l.rows * 100);
    expect(w.elapsedMs).toBeLessThan(2_000);
  });

  /* ---------------------------------------------------------------- */
  /* ④ QA Q5 — 축약이 생략한 유일한 "스키마 미강제" 조인키              */
  /* ---------------------------------------------------------------- */

  it('★ _TDAFactUnit 의 (CompanySeq,FactUnit) 은 유일하다 (깨지면 COUNT 과소추정)', async () => {
    // PK 는 (FactUnit, BizUnit, CompanySeq) 라 이 유일성은 **스키마가 강제하지 않는다**.
    // 한 FactUnit 이 두 BizUnit 으로 등록되면 적재층 행이 ×2 가 되고 COUNT 는 그대로다.
    // = 게이트가 뚫린다. 마스터 데이터 변경 한 번으로 성립하는 잠재 결함이라 여기서 감시한다.
    const request = mssql.request();
    const r = await request.query<{ dup: number }>(`
      SELECT COUNT(*) AS dup FROM (
        SELECT CompanySeq, FactUnit FROM _TDAFactUnit WITH(NOLOCK)
         GROUP BY CompanySeq, FactUnit HAVING COUNT(*) > 1
      ) AS t
    `);
    expect(r.recordset[0].dup).toBe(0);
  });

  /* ---------------------------------------------------------------- */
  /* ⑤ 비용 — 게이트가 게이트답게 싼가                                  */
  /* ---------------------------------------------------------------- */

  it('두 축 모두에서 게이트 총비용(L+W)이 1초 미만이다', async () => {
    for (const query of [
      q({}),
      {
        factUnit: 2,
        workDate: '20260701',
        workDateTo: '20260707',
      } as MmOutReqItemQueryDto,
    ]) {
      const l = await repo.countRows(query);
      const w = await repo.countScanWidth(query);
      expect([
        JSON.stringify(query),
        l.elapsedMs + w.elapsedMs < 1_000,
      ]).toEqual([JSON.stringify(query), true]);
    }
  });
});

// 실DB 통합 — ROU 조회 2화면(5402 소요자재조회 · 5403 워크센터조회). **조회 전용**.
// 전사 공통 규칙(실서버 단일기준·READ-ONLY) 적용.
import * as fs from 'fs';
import * as path from 'path';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdRouListService, asText } from './pd-rou-list.service';
import {
  PD_ROU_ITEM_PROC_MAT_LIST_REGISTRY,
  PD_ROU_ITEM_PROC_WC_LIST_REGISTRY,
} from './pd-rou-list.registry';

jest.setTimeout(180000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

const CFG_DIR = path.resolve(
  __dirname,
  '../../../../../pop-monitoring-frontend/screen-config/pd-meta',
);

describe('pd rou 조회 2화면 (int, read-only)', () => {
  let app: INestApplication | null = null;
  let service: PdRouListService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        PdRouListService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(PdRouListService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  const direct = async (
    sp: string,
    serviceSeq: number,
    pgmSeq: number,
    fields: Record<string, string | number>,
  ) => {
    const inner = Object.entries(fields)
      .map(([k, v]) => `<${k}>${String(v)}</${k}>`)
      .join('');
    const rq = mssql.request();
    rq.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`,
    );
    rq.input('xmlFlags', sql.Int, 2);
    rq.input('ServiceSeq', sql.Int, serviceSeq);
    rq.input('WorkingTag', sql.NVarChar(10), 'Q');
    rq.input('CompanySeq', sql.Int, 1);
    rq.input('LanguageSeq', sql.Int, 1);
    rq.input('UserSeq', sql.Int, 0);
    rq.input('PgmSeq', sql.Int, pgmSeq);
    const r = await rq.execute(sp);
    return (r.recordset ?? []) as Record<string, unknown>[];
  };

  it('검증 대상 DB가 앱 대상 DB와 동일하다 (전사 규칙 R1/R3)', async () => {
    const r = await mssql
      .request()
      .query('SELECT @@SERVERNAME AS srv, DB_NAME() AS db');
    const { srv, db } = r.recordset[0] as { srv: string; db: string };
    expect(String(srv).toUpperCase()).toBe('ERP-DB-MAIN');
    expect(String(db).toUpperCase()).toBe('EVDM');
  });

  it('registry 2종이 추출기 JSON과 드리프트 없다 + provenance가 운영이다', () => {
    const cases = [
      {
        file: 'pd-rou-item-proc-mat-list.json',
        reg: PD_ROU_ITEM_PROC_MAT_LIST_REGISTRY,
      },
      {
        file: 'pd-rou-item-proc-wc-list.json',
        reg: PD_ROU_ITEM_PROC_WC_LIST_REGISTRY,
      },
    ];
    for (const { file, reg } of cases) {
      const p = path.join(CFG_DIR, file);
      expect(fs.existsSync(p)).toBe(true);
      const cfg = JSON.parse(fs.readFileSync(p, 'utf-8')) as {
        pgmSeq: number;
        actions: {
          event: string;
          steps: { sp: string; serviceSeq: number }[];
        }[];
        _provenance?: { server: string };
      };
      expect(cfg.pgmSeq).toBe(reg.pgmSeq);
      expect(cfg._provenance?.server).toBe('ERP-DB-MAIN');
      const qa = cfg.actions.find((a) => a.event === '조회');
      expect(qa!.steps[0].sp).toBe(reg.queries.list.sp);
      expect(qa!.steps[0].serviceSeq).toBe(reg.defaultServiceSeq);
    }
  });

  it('조회 전용이므로 쓰기 체인이 없다', () => {
    expect(Object.keys(PD_ROU_ITEM_PROC_MAT_LIST_REGISTRY.chains)).toHaveLength(
      0,
    );
    expect(Object.keys(PD_ROU_ITEM_PROC_WC_LIST_REGISTRY.chains)).toHaveLength(
      0,
    );
  });

  // ── 5402 소요자재조회 ─────────────────────────────────────────────────────
  const MAT_EMPTY = {
    FactUnit: 0,
    UMItemClass: 0,
    ProcSeq: 0,
    BOMRev: '',
    ProcRev: 0,
    ItemName: '',
    ItemNo: '',
    Spec: '',
    MatItemName: '',
    MatItemNo: '',
    MatSpec: '',
    AssetSeq: 0,
  };

  /**
   * ★ 5402는 **무조건 전체 조회가 타임아웃**한다 (실측: 30s 초과, MSSQL_REQUEST_TIMEOUT=30000).
   *   `_TPDROUItemProcMat` 197,361행 × 다중 조인이라 원본 화면도 동일하다(SP가 같다).
   *   따라서 실사용 패턴대로 **조건을 걸고** 검증한다. 조건 없는 호출을 테스트에 두면
   *   "느려서 실패"가 상시 빨간불이 되어 진짜 회귀를 가린다.
   */
  /**
   * 표본은 **SP가 실제로 돌려주는 품번**에서 고른다.
   * 처음엔 `_TPDROUItemProcMat`에서 골랐는데 **0건**이 나왔다 — SP의 조인 체인이
   * 그 품목을 걸러냈기 때문이다(자재 테이블에 행이 있다고 화면에 나오는 게 아니다).
   * "원본 테이블에 있으니 조회될 것"이라는 가정 자체가 틀렸다.
   * → 후보를 여러 개 만들어 **실제로 결과가 나오는 첫 품번**을 쓴다. 못 찾으면 loud fail.
   */
  const pickItemNo = async (): Promise<string> => {
    const r = await mssql.request().query(
      `SELECT TOP 20 I.ItemNo
         FROM _TPDROUItemProcMat M WITH(NOLOCK)
         JOIN _TPDROUItemProcRev V WITH(NOLOCK)
           ON V.CompanySeq = M.CompanySeq AND V.ItemSeq = M.ItemSeq
         JOIN _TDAItem I WITH(NOLOCK)
           ON I.CompanySeq = M.CompanySeq AND I.ItemSeq = M.ItemSeq
        WHERE M.CompanySeq = 1
          AND I.ItemNo IS NOT NULL AND LEN(I.ItemNo) >= 3
        GROUP BY I.ItemNo
        ORDER BY COUNT(*) DESC`,
    );
    const cands = (r.recordset as { ItemNo: unknown }[])
      .map((x) => (typeof x.ItemNo === 'string' ? x.ItemNo.trim() : ''))
      .filter((n) => n.length >= 3 && !/[%_[\]]/.test(n));
    expect(cands.length).toBeGreaterThan(0);

    for (const c of cands) {
      const rows = await service.matList({ itemNo: c });
      if (rows.length > 0) return c;
    }
    throw new Error(
      `5402 표본 탐색 실패 — 후보 ${cands.length}건 모두 0행. SP 조인 조건 재확인 필요`,
    );
  };

  it('5402: SP 직접 실행과 집합·정렬키 일치 (조건 지정)', async () => {
    const itemNo = await pickItemNo();
    const via = await service.matList({ itemNo });
    const raw = await direct(
      '_SPDROUItemProcMatListQuery',
      PD_ROU_ITEM_PROC_MAT_LIST_REGISTRY.defaultServiceSeq,
      PD_ROU_ITEM_PROC_MAT_LIST_REGISTRY.pgmSeq,
      { ...MAT_EMPTY, ItemNo: itemNo },
    );
    expect(via.length).toBe(raw.length);
    expect(via.length).toBeGreaterThan(0);

    // ★ SP가 `ORDER BY B.ItemNo, A.BOMRev, A.ProcRev, M.ProcNo`로 정렬 — 웹은 재정렬하지 않는다.
    //   동률로 행 순서가 흔들릴 수 있어 집합 동등 + 정렬키 시퀀스로 판정한다.
    const key = (r: Record<string, unknown>) => JSON.stringify(r);
    expect(via.map(key).sort()).toEqual(raw.map(key).sort());
    // ★ 순서 단언은 이 화면에서 **성립하지 않는다** (2026-07-28 실측).
    //   SP의 `ORDER BY B.ItemNo, A.BOMRev, A.ProcRev, M.ProcNo` 4키로도 동률이 남아
    //   (표본 전 행이 `FX000-4289-#0079_1|00|00|1`로 동일) 호출마다 행 순서가 뒤바뀐다.
    //   SQL Server는 동률 행의 순서를 보장하지 않는다.
    //   → 순서를 단언하면 상시 빨간불이 되어 진짜 회귀를 가린다. **집합 동등으로만 판정**한다.
    //   "웹이 재정렬하지 않는다"는 구조적으로 보장된다 — `matList()`에 정렬 코드가 없다(아래 단언).
    expect(PdRouListService.prototype.matList.toString()).not.toContain(
      '.sort(',
    );
  });

  it('5402: 품번 조건이 실제로 그 품번만 돌려준다', async () => {
    const itemNo = await pickItemNo();
    const rows = await service.matList({ itemNo });
    expect(rows.length).toBeGreaterThan(0);
    // 원본 SP가 접두 LIKE이므로 결과는 전부 그 접두로 시작해야 한다
    rows.forEach((r) => expect(asText(r.ItemNo).startsWith(itemNo)).toBe(true));
  });

  // ── 5403 워크센터조회 ─────────────────────────────────────────────────────
  const WC_EMPTY = {
    FactUnit: 0,
    UMItemClass: 0,
    ProcSeq: 0,
    SMWorkcenterType: 0,
    WorkCenterSeq: 0,
    ProcRev: '',
    BOMRev: '',
    ItemSeq: 0,
    ItemName: '',
    ItemNo: '',
    Spec: '',
    IsNotReg: '0',
  };

  it('5403: SP 직접 실행과 집합 동등 (SP에 ORDER BY 없어 웹이 정렬)', async () => {
    const via = await service.wcList({});
    const raw = await direct(
      '_SPDROUItemProcWCListQuery',
      PD_ROU_ITEM_PROC_WC_LIST_REGISTRY.defaultServiceSeq,
      PD_ROU_ITEM_PROC_WC_LIST_REGISTRY.pgmSeq,
      WC_EMPTY,
    );
    expect(via.length).toBe(raw.length);
    expect(via.length).toBeGreaterThan(0);
    const key = (r: Record<string, unknown>) => JSON.stringify(r);
    expect(via.map(key).sort()).toEqual(raw.map(key).sort());
  });

  it('5403: 웹 정렬이 실제로 적용된다 (ItemNo 비감소)', async () => {
    const via = await service.wcList({});
    expect(via.length).toBeGreaterThan(1);
    for (let i = 1; i < via.length; i++) {
      expect(
        asText(via[i - 1].ItemNo).localeCompare(asText(via[i].ItemNo)),
      ).toBeLessThanOrEqual(0);
    }
  });

  // ── 입력 검증 ─────────────────────────────────────────────────────────────
  it('배열/객체·NaN·INT32 초과·길이초과는 400', async () => {
    await expect(service.matList({ itemNo: ['a', 'b'] })).rejects.toThrow(
      /itemNo/,
    );
    await expect(service.matList({ procSeq: 'abc' })).rejects.toThrow(
      /procSeq/,
    );
    await expect(service.matList({ procSeq: '2147483648' })).rejects.toThrow(
      /procSeq/,
    );
    await expect(service.matList({ bomRev: '123' })).rejects.toThrow(/bomRev/); // nchar(2)
  });

  it('★ 두 화면의 ProcRev/BOMRev 타입이 서로 다르다 (계약 고정)', async () => {
    // 5402: ProcRev int / BOMRev nchar(2)
    // 5403: ProcRev nchar(2) / BOMRev nvarchar(20)
    // 같은 계열인데 타입이 뒤바뀌어 있어 복붙하면 조용히 틀린다. 경계값으로 고정한다.
    await expect(service.matList({ procRev: 'AB' })).rejects.toThrow(/procRev/); // int인데 문자
    await expect(service.wcList({ procRev: '123' })).rejects.toThrow(/procRev/); // nchar(2) 초과
    await expect(service.wcList({ bomRev: 'x'.repeat(21) })).rejects.toThrow(
      /bomRev/,
    ); // nvarchar(20) 초과
  });
});

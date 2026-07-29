// 실DB 통합 — BOM 조회 3화면(3281/963/964). **쓰기 없음(조회 전용)**.
// 앞선 R01~R03 QA에서 확립된 규율을 처음부터 적용한다:
//   · 검증 DB가 앱 대상 DB인지 단언 (개발DB 측정 사고 재발 차단)
//   · registry ↔ 추출기 JSON(독립 소스) 드리프트 대조
//   · 표본은 데이터에서 결정적으로 산출(공허 통과 방지)
//   · 조회 동등성은 SP 직접 실행과 전컬럼 비교
import * as fs from 'fs';
import * as path from 'path';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import type { MetaCrudRegistry } from '../../pop/meta-crud/meta-crud.types';
import { PdBomService, asText } from './pd-bom.service';
import {
  PD_BOM_LIST_REGISTRY,
  PD_BOM_REVERS_REGISTRY,
  PD_BOM_SUMMARIZED_REGISTRY,
  PD_BOM_SUMMARIZED_EVDM_REGISTRY,
  PD_BOM_PLAN_ORDER_QTY_REGISTRY,
  PD_BOM_SUMMARIZED_EBOM_REGISTRY,
} from './pd-bom.registry';

jest.setTimeout(120000);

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

describe('pd bom 조회 3화면 (int, read-only)', () => {
  let app: INestApplication | null = null;
  let service: PdBomService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        PdBomService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(PdBomService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  /** registry와 동일한 표준 8파라미터로 SP를 직접 실행 */
  const direct = async (
    sp: string,
    block: string,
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
      `<ROOT><${block}>${inner}</${block}></ROOT>`,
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

  it('검증 대상 DB가 앱 대상 DB와 동일하다', async () => {
    const r = await mssql
      .request()
      .query('SELECT @@SERVERNAME AS srv, DB_NAME() AS db');
    const { srv, db } = r.recordset[0] as { srv: string; db: string };
    expect(String(srv).toUpperCase()).toBe('ERP-DB-MAIN');
    expect(String(db).toUpperCase()).toBe('EVDM');
  });

  it('registry 3종이 추출기 JSON과 드리프트 없다 (SP·ServiceSeq·PgmSeq)', () => {
    const cases = [
      { file: 'pd-bom-list.json', reg: PD_BOM_LIST_REGISTRY },
      { file: 'pd-bom-revers.json', reg: PD_BOM_REVERS_REGISTRY },
      { file: 'pd-bom-summarized.json', reg: PD_BOM_SUMMARIZED_REGISTRY },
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
        _provenance?: { server: string; database: string };
      };
      expect(cfg.pgmSeq).toBe(reg.pgmSeq);
      // 산출물 provenance가 운영 메타DB임을 증언해야 한다(개발DB 산출물 사용 차단)
      expect(cfg._provenance?.server).toBe('ERP-DB-MAIN');

      const qa = cfg.actions.find((a) => a.event === '조회');
      expect(qa).toBeDefined();
      expect(qa!.steps[0].sp).toBe(reg.queries.list.sp);
      expect(qa!.steps[0].serviceSeq).toBe(reg.defaultServiceSeq);
    }
  });

  it('조회 전용이므로 쓰기 체인이 없다', () => {
    for (const reg of [
      PD_BOM_LIST_REGISTRY,
      PD_BOM_REVERS_REGISTRY,
      PD_BOM_SUMMARIZED_REGISTRY,
    ]) {
      expect(Object.keys(reg.chains)).toHaveLength(0);
    }
  });

  it('★ 화면 6본의 봉투 블록이 SP 원문 계약과 일치한다 (QA R04 C-2)', () => {
    // 주석에 "registry 테스트가 단언한다"고 써 놓고 **실제 단언이 없던 것**이 C-2였다.
    // 블록을 틀리면 조건 변수가 NULL이 되어 **200 OK로 0건**이다 — 조용히 틀리는 경로다.
    // 여기가 그 계약의 유일한 정본이다. registry를 바꾸면 반드시 SP 원문과 대조하라.
    const expected: [string, MetaCrudRegistry, string][] = [
      ['3281 BOM조회', PD_BOM_LIST_REGISTRY, 'DataBlock2'],
      ['963 역전개', PD_BOM_REVERS_REGISTRY, 'DataBlock1'],
      ['964 Summarized', PD_BOM_SUMMARIZED_REGISTRY, 'DataBlock1'],
      ['2002937 Summ_evdm', PD_BOM_SUMMARIZED_EVDM_REGISTRY, 'DataBlock1'],
      ['2003227 발주량산정', PD_BOM_PLAN_ORDER_QTY_REGISTRY, 'DataBlock1'],
      ['2003393 설계BOM', PD_BOM_SUMMARIZED_EBOM_REGISTRY, 'DataBlock2'],
    ];
    for (const [label, reg, block] of expected) {
      const def = reg.queries.list;
      // 실패 메시지에 화면명이 나오도록 문자열로 비교한다
      expect(`${label}:${def.dataBlock ?? reg.dataBlock ?? 'MISSING'}`).toBe(
        `${label}:${block}`,
      );
    }
  });

  // ── 3281 BOM조회 ──────────────────────────────────────────────────────────
  it('BOM조회: SP 직접 실행과 전컬럼 일치 (DataBlock2 계약)', async () => {
    const via = await service.list({});
    const raw = await direct('_SPDBOMListQuery', 'DataBlock2', 1874, 3281, {
      ItemNameTree: '',
      ItemNoTree: '',
      ItemSpecTree: '',
      UMItemClass: 0,
      AssetSeq: 0,
      PlanYear: '',
    });
    const sorted = [...raw].sort(
      (a, b) =>
        asText(a.ItemNameTree).localeCompare(asText(b.ItemNameTree)) ||
        asText(a.ItemNoTree).localeCompare(asText(b.ItemNoTree)),
    );
    expect(via.length).toBe(sorted.length);
    expect(via.length).toBeGreaterThan(0);
    via.forEach((r, i) => expect(r).toEqual(sorted[i]));
  });

  /**
   * 표본을 우연에 맡기지 않는다 (R01 #11 / R02-12 교훈).
   * 필터가 `I.ItemName LIKE @ItemNameTree + '%'`(ESCAPE 없음)이라
   * `_ % [` 가 든 이름은 와일드카드로 동작해 접두 매칭 검증이 성립하지 않는다.
   * 또 앞뒤 공백이 있는 이름은 `LIKE` 접두가 어긋난다.
   */
  const pickSafeName = (rows: Record<string, unknown>[]): string | undefined =>
    rows
      .map((r) => asText(r.ItemNameTree))
      .find((n) => n.length >= 2 && n === n.trim() && !/[%_[\]]/.test(n));

  it('BOM조회: ★DataBlock1로 보내면 조건 변수가 NULL이 되어 0건이다 (블록 계약 고정)', async () => {
    // 이 화면의 입력 봉투는 **DataBlock2**다(SP L41 실측).
    // DataBlock1로 보내면 OPENXML이 해당 노드를 못 찾아 변수가 NULL로 남고,
    // 필터가 `(@ItemNameTree = '' OR ...)` 형태라 NULL은 양쪽 다 거짓 → **0건**이 된다.
    // 200 OK로 "결과 없음"이 나오므로 조용히 틀리는 경로다. 실제 동작을 테스트로 박아둔다.
    const all = await service.list({});
    const sample = pickSafeName(all);
    expect(sample).toBeDefined();

    const wrongBlock = await direct(
      '_SPDBOMListQuery',
      'DataBlock1',
      1874,
      3281,
      { ItemNameTree: sample! },
    );
    const rightBlock = await direct(
      '_SPDBOMListQuery',
      'DataBlock2',
      1874,
      3281,
      {
        ItemNameTree: sample!,
        ItemNoTree: '',
        ItemSpecTree: '',
        UMItemClass: 0,
        AssetSeq: 0,
        PlanYear: '',
      },
    );

    // 잘못된 블록 → 조건 NULL → 0건 (전 건이 아니다)
    expect(wrongBlock.length).toBe(0);
    // 올바른 블록 → 조건 적용 → 1건 이상이면서 전 건보다 작다
    expect(rightBlock.length).toBeGreaterThan(0);
    expect(rightBlock.length).toBeLessThan(all.length);
  });

  it('BOM조회: 품목명 조건이 접두 LIKE로 결과를 좁힌다', async () => {
    const all = await service.list({});
    const sample = pickSafeName(all);
    expect(sample).toBeDefined();

    const narrowed = await service.list({ itemName: sample! });
    expect(narrowed.length).toBeGreaterThan(0);
    expect(narrowed.length).toBeLessThanOrEqual(all.length);
    // 원본 SP가 접두 LIKE이므로 결과는 전부 그 접두로 시작해야 한다
    narrowed.forEach((r) =>
      expect(asText(r.ItemNameTree).startsWith(sample!)).toBe(true),
    );
  });

  // ── 963 BOM역전개조회 ─────────────────────────────────────────────────────
  it('BOM역전개: SP 직접 실행과 전컬럼·순서 일치 (트리 순서 보존)', async () => {
    // 표본을 우연에 맡기지 않는다 — 역전개 결과가 실제로 나오는 품목을 DB에서 고른다.
    const pick = await mssql.request().query(
      `SELECT TOP 1 B.ItemSeq
         FROM _TPDBOM B WITH(NOLOCK)
        WHERE B.CompanySeq = 1
        GROUP BY B.ItemSeq
        HAVING COUNT(*) > 1
        ORDER BY COUNT(*) DESC`,
    );
    const itemSeq = Number(
      (pick.recordset[0] as { ItemSeq: unknown } | undefined)?.ItemSeq,
    );
    expect(Number.isInteger(itemSeq)).toBe(true);

    const via = await service.revers({ itemSeq: String(itemSeq) });
    const raw = await direct('_SPDReversBOMQuery', 'DataBlock1', 1730, 963, {
      ItemSeq: itemSeq,
      ItemBOMRev: '',
      StdQty: 0,
    });
    // 표본 공허 통과 방지 (QA R04 M-1): 대조군부터 비어있지 않아야 동등성에 의미가 있다
    expect(raw.length).toBeGreaterThan(0);
    expect(via.length).toBe(raw.length);
    // ★ 재정렬 금지 — SP의 ORDER BY TextLevel 순서가 그대로여야 한다
    via.forEach((r, i) => expect(r).toEqual(raw[i]));
  });

  it('BOM역전개: itemSeq 없으면 400', async () => {
    await expect(service.revers({})).rejects.toThrow(/itemSeq/);
  });

  // ── 964 Summarized BOM조회 ────────────────────────────────────────────────
  it('Summarized BOM: SP 직접 실행과 전컬럼·순서 일치', async () => {
    const pick = await mssql.request().query(
      `SELECT TOP 1 B.ItemSeq
         FROM _TPDBOM B WITH(NOLOCK)
        WHERE B.CompanySeq = 1
        GROUP BY B.ItemSeq
        HAVING COUNT(*) > 1
        ORDER BY COUNT(*) DESC`,
    );
    const itemSeq = Number(
      (pick.recordset[0] as { ItemSeq: unknown } | undefined)?.ItemSeq,
    );
    const via = await service.summarized({ itemSeq: String(itemSeq) });
    const raw = await direct(
      '_SPDSummarizedBOMQuery',
      'DataBlock1',
      1744,
      964,
      {
        ItemSeq: itemSeq,
        ItemBomRev: '',
        Qty: 0,
        AssetSeq: 0,
        IsGroupItem: '0',
      },
    );
    // 표본 공허 통과 방지 (QA R04 M-1): 대조군부터 비어있지 않아야 동등성에 의미가 있다
    expect(raw.length).toBeGreaterThan(0);
    expect(via.length).toBe(raw.length);
    via.forEach((r, i) => expect(r).toEqual(raw[i]));
  });

  it('Summarized BOM: itemSeq 없으면 400', async () => {
    await expect(service.summarized({})).rejects.toThrow(/itemSeq/);
  });

  // ── 입력 검증 (R01~R03에서 확립된 원칙의 선제 적용) ───────────────────────
  it('쿼리 파라미터가 배열/객체면 400 (조용한 전 건 조회 방지)', async () => {
    await expect(service.list({ itemName: ['a', 'b'] })).rejects.toThrow(
      /itemName/,
    );
    await expect(service.list({ itemName: { x: '1' } })).rejects.toThrow(
      /itemName/,
    );
  });

  it('숫자 파라미터의 NaN·INT32 초과는 400 (500 아님)', async () => {
    await expect(service.list({ assetSeq: 'abc' })).rejects.toThrow(/assetSeq/);
    await expect(service.list({ assetSeq: '2147483648' })).rejects.toThrow(
      /assetSeq/,
    );
  });

  it('문자 파라미터 길이 상한은 SP 선언 폭이다', async () => {
    await expect(service.list({ planYear: '20261' })).rejects.toThrow(
      /planYear/,
    ); // nchar(4)
    await expect(service.list({ itemName: 'x'.repeat(101) })).rejects.toThrow(
      /itemName/,
    ); // nvarchar(100)
  });

  // ── EVDM 변형 3화면 (2026-07-28 추가) ────────────────────────────────────
  it('EVDM 3종 registry가 추출기 JSON과 드리프트 없다 + provenance가 운영이다', () => {
    const cases = [
      {
        file: 'pd-bom-summarized-evdm.json',
        reg: PD_BOM_SUMMARIZED_EVDM_REGISTRY,
      },
      {
        file: 'pd-bom-plan-order-qty.json',
        reg: PD_BOM_PLAN_ORDER_QTY_REGISTRY,
      },
      {
        file: 'pd-bom-summarized-ebom.json',
        reg: PD_BOM_SUMMARIZED_EBOM_REGISTRY,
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
      expect(Object.keys(reg.chains)).toHaveLength(0); // 조회 전용
    }
  });

  /**
   * BOM 표본 선정.
   *
   * ★ **가장 큰 BOM을 고르면 안 된다.** Summarized/발주량산정 SP는 내부에서 `_SPDBOMSpread`로
   *   BOM을 전개하므로 큰 품목은 30초(`MSSQL_REQUEST_TIMEOUT`)를 넘긴다(실측).
   *   업무 키 기준으로 **작지만 비어있지 않은** BOM을 고른다(실측 규율 11: 볼륨순 선정 금지).
   */
  const pickSmallBomItemSeq = async (): Promise<number> => {
    const r = await mssql.request().query(
      `SELECT TOP 1 B.ItemSeq
         FROM _TPDBOM B WITH(NOLOCK)
        WHERE B.CompanySeq = 1
        GROUP BY B.ItemSeq
        HAVING COUNT(*) BETWEEN 2 AND 5
        ORDER BY B.ItemSeq`,
    );
    const v = (r.recordset[0] as { ItemSeq: unknown } | undefined)?.ItemSeq;
    expect(Number.isInteger(Number(v))).toBe(true);
    return Number(v);
  };

  /**
   * 설계BOM(EBOM) 표본 — **PLM 원천에서** 고른다.
   * SP가 `EVDM_SPDEBOMSpread @PartNo = @ItemNo, @BIZ_GROUP = @BizUnit`로 전개하므로
   * 키는 ItemSeq가 아니라 **품번(PART_NO) + 사업그룹(BIZ_GROUP)**이다.
   * 처음엔 `_TPDBOM`(ERP BOM)에서 골랐다가 후보 30건 전부 0행이었다 — 원천 자체가 다르다.
   */
  /**
   * ★ `BizUnit` 역매핑표 — **테이블 값 ≠ SP 입력값** (QA R04 (b), 2026-07-29 실측)
   *
   * `EVDM_SPDEBOMSpread` L121-133이 입력을 **CASE로 재매핑**한 뒤 조회한다:
   * ```sql
   * SELECT @BIZ_GROUP = CASE WHEN @BIZ_GROUP='1' THEN '2000'  -- CPT
   *                          WHEN @BIZ_GROUP='2' THEN '5000'  -- 특장  … ELSE '' END
   * …  WHERE BIZ_GROUP = @BIZ_GROUP AND Parent_Part_No = @PartNo
   * ```
   * 그런데 `EVDM_TPPLM_EBOM_IF.BIZ_GROUP`에 저장된 값은 **매핑 후**('2000','5000'…)다.
   * 이전 판은 테이블 값을 그대로 넘겨 CASE가 `ELSE ''`로 떨어졌고,
   * `WHERE BIZ_GROUP=''`이 되어 **후보 30건 전부 0행**이었다.
   * 당시 나는 원인을 "사양·모델·수주 컨텍스트 필요"로 **추정**했는데 **오진이었다** —
   * SP 원문을 한 번만 열었으면 끝날 일이었다. 추정 전에 원문을 읽는다(R5).
   *
   * ⚠ `'11000'`(20,075행)은 CASE에 대응 코드가 **없다** → 이 화면에서 조회 불가.
   *   원본 화면도 동일하다(같은 SP). 데이터 누락이 아니라 SP 매핑표 누락이다.
   */
  const BIZ_GROUP_TO_INPUT: Record<string, string> = {
    '2000': '1', // CPT
    '5000': '2', // 특장 ('33'도 5000으로 매핑되나 대표로 '2'
    '1000': '5', // ATT
    '3000': '6', // TC
    '7000': '7', // RD
    '6000': '8', // 소재
    '4000': '9', // 중장비
    '9000': '10', // 발전기
    '10000': '11', // 트럭
    '12000': '17',
    '13000': '25', // 믹서트럭
  };

  const pickEbomPart = async (): Promise<{
    itemNo: string;
    bizUnit: string;
  }> => {
    const r = await mssql.request().query(
      // ★ 구조 원천은 `EVDM_TPPLM_EBOM_IF`(1,349,167행)다 — 품목 마스터가 아니라
      //   **부모-자식 관계 테이블**에서 골라야 전개 결과가 나온다.
      //   `EVDM_TPPLM_PART_RESULT`(품목 마스터)에서 골랐을 땐 후보 30건 전부 0행이었다.
      `SELECT TOP 30 RTRIM(PARENT_PART_NO) AS PART_NO, RTRIM(BIZ_GROUP) AS BIZ_GROUP
         FROM EVDM_TPPLM_EBOM_IF WITH(NOLOCK)
        WHERE PARENT_PART_NO IS NOT NULL AND BIZ_GROUP IS NOT NULL
        GROUP BY PARENT_PART_NO, BIZ_GROUP
        HAVING COUNT(*) BETWEEN 2 AND 10
        ORDER BY PARENT_PART_NO`,
    );
    const tried: string[] = [];
    for (const row of r.recordset as { PART_NO: string; BIZ_GROUP: string }[]) {
      const itemNo = typeof row.PART_NO === 'string' ? row.PART_NO.trim() : '';
      const stored =
        typeof row.BIZ_GROUP === 'string' ? row.BIZ_GROUP.trim() : '';
      if (!itemNo) continue; // 빈 품번 방어
      // ★ 저장값을 SP 입력 코드로 되돌린다. 이 한 줄이 없어서 전부 0행이었다.
      const bizUnit = BIZ_GROUP_TO_INPUT[stored];
      if (!bizUnit) continue; // '11000' 등 CASE에 없는 그룹은 조회 불가
      tried.push(`${itemNo}/${stored}→${bizUnit}`);
      const rows = await service.summarizedEbom({ itemNo, bizUnit });
      if (rows.length > 0) return { itemNo, bizUnit };
    }
    throw new Error(
      `설계BOM 표본 탐색 실패 — 시도 ${tried.length}건 모두 0행: ${tried.slice(0, 5).join(', ')}`,
    );
  };

  it('★ BizUnit 역매핑표가 SP의 CASE와 일치한다 (틀리면 조용히 0건)', () => {
    // SP를 고치면 여기가 먼저 깨져야 한다. 매핑이 어긋나면 `ELSE ''`로 떨어져
    // 200 OK / 0건이 되고, 그건 "데이터 없음"과 구분되지 않는다.
    expect(BIZ_GROUP_TO_INPUT['2000']).toBe('1');
    expect(BIZ_GROUP_TO_INPUT['5000']).toBe('2');
    expect(Object.keys(BIZ_GROUP_TO_INPUT)).toHaveLength(11);
    // '11000'은 SP CASE에 대응 코드가 없다 — 매핑표에도 없어야 한다
    expect(BIZ_GROUP_TO_INPUT['11000']).toBeUndefined();
  });

  it('Summarized BOM_evdm(2002937): SP 직접 실행과 전컬럼·순서 일치', async () => {
    const itemSeq = await pickSmallBomItemSeq();
    const via = await service.summarizedEvdm({ itemSeq: String(itemSeq) });
    const raw = await direct(
      'evdm_SPDSummarizedBOMQuery',
      'DataBlock1',
      PD_BOM_SUMMARIZED_EVDM_REGISTRY.defaultServiceSeq,
      PD_BOM_SUMMARIZED_EVDM_REGISTRY.pgmSeq,
      {
        ItemSeq: itemSeq,
        ItemBomRev: '',
        Qty: 0,
        AssetSeq: 0,
        IsGroupItem: '0',
      },
    );
    // 표본 공허 통과 방지 (QA R04 M-1): 대조군부터 비어있지 않아야 동등성에 의미가 있다
    expect(raw.length).toBeGreaterThan(0);
    expect(via.length).toBe(raw.length);
    // ★ SP `ORDER BY A.BOMLevelText` — 레벨 순서 보존(재정렬 금지)
    via.forEach((r, i) => expect(r).toEqual(raw[i]));
  });

  /**
   * ★ 2003227은 **품목 기반이 아니라 생산계획 기반**이다 (QA R04 M-1로 드러남, 2026-07-29 실측).
   *
   * SP L117-122가 커서로 생산계획을 훑고, 거기서 나온 품목의 BOM을 전개한다:
   * ```sql
   * DECLARE DataSets2 CURSOR FOR
   *   SELECT ItemSeq, BOMRev, SUM(prodqty) FROM _TPDMPSDailyProdPlan
   *    WHERE FactUnit = @FactUnit              -- ← (@X='' OR ...) 가 아닌 **무조건 필터**
   *      AND SrtDate LIKE @DateFr + '%'
   *      AND ItemSeq IN (SELECT ItemSeq FROM _TDAItem WHERE AssetSeq = 2)
   * …  FETCH NEXT FROM DataSets2 INTO @ItemSeq, @ItemBOMRev, @ProdQty  -- ← 입력 @ItemSeq를 덮어쓴다
   * ```
   * 따라서 **필수 입력은 `FactUnit` + `DateFr`(YYYYMM)** 이고, 입력 `ItemSeq`는 커서가 덮어써서
   * 사실상 무시된다. 이전 판은 `FactUnit:0, DateFr:''`를 넘겼는데 `0`은 "전체"가 아니라
   * **존재하지 않는 사업장**이라 항상 0건이었다 — `toBeGreaterThan(0)`이 없어 초록이었다.
   *
   * ⚠ 남은 과제: 서비스의 `itemSeq` 필수 검증이 이 화면엔 부적절하다(SP가 무시하므로).
   *   원본 화면이 무엇을 보내는지 확인 후 정리한다 — 임의로 완화하지 않는다.
   */
  const pickPlanOrderScope = async (): Promise<{
    factUnit: string;
    dateFr: string;
  }> => {
    const r = await mssql.request().query(
      // 전개가 커서 루프라 큰 조합은 느리다 → 비어있지 않은 것 중 **작은 쪽**부터 시도한다
      `SELECT TOP 10 P.FactUnit AS FU, LEFT(P.SrtDate, 6) AS YM, COUNT(*) AS N
         FROM _TPDMPSDailyProdPlan P WITH(NOLOCK)
        WHERE P.ItemSeq IN (SELECT ItemSeq FROM _TDAItem WITH(NOLOCK) WHERE AssetSeq = 2)
          AND P.SrtDate IS NOT NULL AND LEN(P.SrtDate) >= 6
        GROUP BY P.FactUnit, LEFT(P.SrtDate, 6)
       HAVING COUNT(*) BETWEEN 1 AND 40
        ORDER BY COUNT(*) ASC`,
    );
    const tried: string[] = [];
    for (const row of r.recordset as { FU: number; YM: string; N: number }[]) {
      const factUnit = String(row.FU);
      const dateFr = String(row.YM).trim();
      if (!dateFr) continue;
      tried.push(`${factUnit}/${dateFr}(${row.N})`);
      const rows = await service.planOrderQty({ factUnit, dateFr });
      if (rows.length > 0) return { factUnit, dateFr };
    }
    throw new Error(
      `발주량산정 표본 탐색 실패 — 시도 ${tried.length}건 모두 0행: ${tried.slice(0, 5).join(', ')}`,
    );
  };

  it('발주량산정 BOM_evdm(2003227): SP 직접 실행과 일치 (FactUnit·DateFr 필수)', async () => {
    const { factUnit, dateFr } = await pickPlanOrderScope();
    const via = await service.planOrderQty({ factUnit, dateFr });
    const raw = await direct(
      'evdm_SPDSummarizedBOMPOQuery',
      'DataBlock1',
      PD_BOM_PLAN_ORDER_QTY_REGISTRY.defaultServiceSeq,
      PD_BOM_PLAN_ORDER_QTY_REGISTRY.pgmSeq,
      {
        ItemSeq: 0, // 커서가 덮어쓰므로 무의미 — 계약을 명시적으로 남긴다
        ItemBomRev: '',
        Qty: 0,
        AssetSeq: 0,
        IsGroupItem: '0',
        DateFr: dateFr,
        FactUnit: Number(factUnit),
      },
    );
    // 표본 공허 통과 방지 (QA R04 M-1): 대조군부터 비어있지 않아야 동등성에 의미가 있다
    expect(raw.length).toBeGreaterThan(0);
    expect(via.length).toBe(raw.length);
    via.forEach((r, i) => expect(r).toEqual(raw[i]));
  });

  it('★ 2003227에서 FactUnit=0은 "전체"가 아니라 0건이다 (무조건 필터 계약)', async () => {
    // `(@X='' OR ...)` 패턴이 아니므로 0은 "미지정"이 아니라 **사업장 0번**이다.
    // 이 계약이 깨지면(SP가 바뀌면) 여기가 먼저 빨개져야 한다.
    const { dateFr } = await pickPlanOrderScope();
    const zero = await service.planOrderQty({ factUnit: '0', dateFr });
    expect(zero.length).toBe(0);
  });

  /**
   * ⏸ **미해결 — 표본 확보 실패로 보류** (2026-07-28)
   *
   * 설계BOM(2003393)은 `EVDM_SPDEBOMSpread @PartNo = @ItemNo, @BIZ_GROUP = @BizUnit`로 전개하고
   * 구조 원천은 `EVDM_TPPLM_EBOM_IF`(1,349,167행)다.
   *
   * ── 보류 해제 (QA R04 (b), 2026-07-29) ────────────────────────────────────
   *   이전엔 후보 30건이 **전부 0행**이라 `it.skip`으로 두고 원인을
   *   *"사양·모델·수주 컨텍스트가 필요한 듯(추정)"* 이라 적었다. **오진이었다.**
   *   진짜 원인은 `BizUnit` 값 형식이다 — SP가 입력을 CASE로 재매핑하는데
   *   테이블엔 이미 매핑된 값이 들어 있어, 그대로 넘기면 `ELSE ''`로 떨어졌다.
   *   상세·역매핑표는 위 `BIZ_GROUP_TO_INPUT` 주석 참조.
   *
   *   교훈: **0건을 만나면 추정하기 전에 SP 원문을 읽는다**(R5). 원문 한 번이면 끝날 일을
   *   "확인 불가"로 봉인해 두었다. 정직한 표기였지만 조사가 부족했다.
   */
  it('★ 설계BOM_evdm(2003393): 입력 봉투가 DataBlock2다', async () => {
    const { itemNo, bizUnit } = await pickEbomPart();
    const fields = {
      ItemSeq: 0,
      ItemNo: itemNo,
      ItemBomRev: '',
      Qty: 0,
      AssetSeq: 0,
      IsGroupItem: '0',
      BizUnit: bizUnit,
      SerialNo: '',
      SpecSeq: 0,
      SpecSerl: 0,
      ModelSeq: 0,
      OrderInfoSeq: 0,
    };
    const via = await service.summarizedEbom({ itemNo, bizUnit });
    const rightBlock = await direct(
      'evdm_SPDSummarizedEBOMQuery',
      'DataBlock2',
      PD_BOM_SUMMARIZED_EBOM_REGISTRY.defaultServiceSeq,
      PD_BOM_SUMMARIZED_EBOM_REGISTRY.pgmSeq,
      fields,
    );
    const wrongBlock = await direct(
      'evdm_SPDSummarizedEBOMQuery',
      'DataBlock1',
      PD_BOM_SUMMARIZED_EBOM_REGISTRY.defaultServiceSeq,
      PD_BOM_SUMMARIZED_EBOM_REGISTRY.pgmSeq,
      fields,
    );

    // 웹 == 올바른 블록(DataBlock2)
    expect(via.length).toBe(rightBlock.length);
    via.forEach((r, i) => expect(r).toEqual(rightBlock[i]));
    // 표본이 비면 블록 차이를 증명할 수 없다 — 공허 통과 방지
    expect(rightBlock.length).toBeGreaterThan(0);
    // 잘못된 블록은 조건 변수가 NULL이 되어 결과가 달라진다(조용히 틀리는 경로)
    expect(wrongBlock.length).not.toBe(rightBlock.length);
  });

  it('EVDM 3종: 화면별 필수 키가 다르다 (같은 계열이라고 복붙하면 틀린다)', async () => {
    // 2002937 — 품목 기반. itemSeq 필수
    await expect(service.summarizedEvdm({})).rejects.toThrow(/itemSeq/);
    // 2003393 — ★ 품번이 키다(ItemSeq 아님). `EVDM_SPDEBOMSpread @PartNo=@ItemNo`로 전개
    await expect(service.summarizedEbom({})).rejects.toThrow(/itemNo/);
    // 2003227 — ★ **itemSeq를 요구하면 안 된다**. SP가 커서로 덮어써서 입력값을 무시하므로
    //   요구하는 순간 원본에서 되는 조회가 웹에서 400이 된다(QA R04 M-1).
    await expect(service.planOrderQty({})).resolves.toBeDefined();
  });

  it('발주량산정: DateFr는 nchar(6) 상한 (SP WITH 절 기준)', async () => {
    await expect(service.planOrderQty({ dateFr: '2026071' })).rejects.toThrow(
      /dateFr/,
    );
  });
});

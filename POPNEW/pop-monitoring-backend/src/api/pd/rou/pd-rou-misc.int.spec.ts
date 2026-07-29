// 실DB 통합 — PD 조회 3화면(970 생산품목 · 4959/4960 BOM권한 · 6611 워크센터간편).
// **조회 전용**(저장 미구현). 전사 공통 규칙(실서버 단일기준·READ-ONLY) 적용.
import * as fs from 'fs';
import * as path from 'path';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdRouMiscService } from './pd-rou-misc.service';
import {
  PD_ROU_FACT_UNIT_ITEM_REGISTRY,
  PD_BOM_AUTHORITY_REGISTRY,
  PD_BOM_AUTHORITY_SIBLING_PGM_SEQ,
  PD_BOM_AUTHORITY_TAGS,
  PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY,
} from './pd-rou-misc.registry';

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

describe('pd 조회 3화면 970/4959·4960/6611 (int, read-only)', () => {
  let app: INestApplication | null = null;
  let service: PdRouMiscService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        PdRouMiscService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(PdRouMiscService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  /**
   * 대조군 — SP를 엔진 없이 직접 호출한다.
   *
   * ★ `workingTag`를 **인자로 받는다**(QA R04 C-1). 이전 판은 `'Q'` 하드코딩이라
   *   `_SPDBOMDeptAuthorityQuery`처럼 tag로 분기하는 SP에서 **대조군이 피검체와 같은 결함을
   *   공유**했다 — 둘 다 0건이라 `0 === 0`으로 초록이었다.
   *   대조군은 피검체와 **다른 경로**로 정답을 만들어야 의미가 있다.
   */
  const direct = async (
    sp: string,
    serviceSeq: number,
    pgmSeq: number,
    fields: Record<string, string | number>,
    workingTag = 'Q',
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
    rq.input('WorkingTag', sql.NVarChar(10), workingTag);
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

  it('registry 3종이 추출기 JSON과 드리프트 없다 + provenance가 운영이다', () => {
    const cases = [
      {
        file: 'pd-rou-fact-unit-item.json',
        reg: PD_ROU_FACT_UNIT_ITEM_REGISTRY,
        queryKey: 'list',
      },
      {
        file: 'pd-bom-item-authority.json',
        reg: PD_BOM_AUTHORITY_REGISTRY,
        // 4959/4960은 조회가 3분기라 'list'가 없다 — 대표로 itemList를 대조한다
        queryKey: 'itemList',
      },
      {
        file: 'pd-rou-item-proc-wc-single.json',
        reg: PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY,
        queryKey: 'list',
      },
    ];
    for (const { file, reg, queryKey } of cases) {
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
      expect(qa!.steps[0].sp).toBe(reg.queries[queryKey].sp);
      expect(qa!.steps[0].serviceSeq).toBe(reg.defaultServiceSeq);
    }
  });

  it('★ 조회 정의마다 dataBlock이 명시돼 있다 (QA R04 C-2)', () => {
    // 봉투 블록은 화면마다 다르고, 틀리면 조건이 NULL이 되어 **200 OK로 0건**이다.
    // "registry 테스트가 단언한다"고 주석에 써놓고 실제 단언이 없던 것이 C-2였다.
    for (const reg of [
      PD_ROU_FACT_UNIT_ITEM_REGISTRY,
      PD_BOM_AUTHORITY_REGISTRY,
      PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY,
    ]) {
      for (const [key, def] of Object.entries(reg.queries)) {
        expect(`${reg.screenKey}.${key}:${def.dataBlock ?? 'MISSING'}`).toBe(
          `${reg.screenKey}.${key}:DataBlock1`,
        );
      }
    }
  });

  it('★ 4959와 4960은 같은 SP·ServiceSeq를 쓴다 (단, 결과셋은 tag로 갈린다)', () => {
    const a = JSON.parse(
      fs.readFileSync(
        path.join(CFG_DIR, 'pd-bom-dept-authority.json'),
        'utf-8',
      ),
    ) as {
      pgmSeq: number;
      actions: { event: string; steps: { sp: string; serviceSeq: number }[] }[];
    };
    const b = JSON.parse(
      fs.readFileSync(
        path.join(CFG_DIR, 'pd-bom-item-authority.json'),
        'utf-8',
      ),
    ) as {
      pgmSeq: number;
      actions: { event: string; steps: { sp: string; serviceSeq: number }[] }[];
    };

    expect(a.pgmSeq).toBe(PD_BOM_AUTHORITY_SIBLING_PGM_SEQ); // 4959
    expect(b.pgmSeq).toBe(PD_BOM_AUTHORITY_REGISTRY.pgmSeq); // 4960

    const qs = (c: typeof a) =>
      c.actions.find((x) => x.event === '조회')!.steps[0];
    // SP·서비스는 같다. **하지만 결과셋은 `@WorkingTag`로 갈린다** — 이 단언만 보고
    // "백엔드 조회 1개면 된다"고 결론내면 안 된다(그 결론이 C-1을 만들었다).
    // 분기 계약은 위 'registry의 조회 3종이 SP 분기 tag와 일치한다'가 따로 지킨다.
    expect(qs(a).sp).toBe(qs(b).sp);
    expect(qs(a).serviceSeq).toBe(qs(b).serviceSeq);
  });

  it('★ 6611은 조회와 저장의 ServiceSeq가 다르다 (조회 4643 / 저장 3009)', () => {
    const cfg = JSON.parse(
      fs.readFileSync(
        path.join(CFG_DIR, 'pd-rou-item-proc-wc-single.json'),
        'utf-8',
      ),
    ) as { actions: { event: string; steps: { serviceSeq: number }[] }[] };
    const q = cfg.actions.find((a) => a.event === '조회')!.steps[0].serviceSeq;
    const s = cfg.actions.find((a) => a.event === '저장')!.steps[0].serviceSeq;
    expect(q).not.toBe(s);
    // registry의 defaultServiceSeq는 조회 기준이다. 저장을 붙일 땐 step에 3009를 명시해야 한다.
    expect(PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY.defaultServiceSeq).toBe(q);
  });

  it('조회 전용이므로 쓰기 체인이 없다', () => {
    for (const reg of [
      PD_ROU_FACT_UNIT_ITEM_REGISTRY,
      PD_BOM_AUTHORITY_REGISTRY,
      PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY,
    ]) {
      expect(Object.keys(reg.chains)).toHaveLength(0);
    }
  });

  // ── 970 생산사업장별생산품목등록 ──────────────────────────────────────────
  it('970: SP 직접 실행과 집합 동등 (SP에 ORDER BY 없어 웹이 정렬)', async () => {
    const via = await service.factUnitItem({});
    const raw = await direct(
      '_SPDROUFactUnitItemQuery',
      PD_ROU_FACT_UNIT_ITEM_REGISTRY.defaultServiceSeq,
      PD_ROU_FACT_UNIT_ITEM_REGISTRY.pgmSeq,
      {
        FactUnit: 0,
        ItemClass: 0,
        ItemName: '',
        ItemNo: '',
        Spec: '',
        PlanYear: '',
      },
    );
    expect(raw.length).toBeGreaterThan(0); // 대조군부터 비어있지 않아야 의미가 있다
    expect(via.length).toBe(raw.length);
    const key = (r: Record<string, unknown>) => JSON.stringify(r);
    expect(via.map(key).sort()).toEqual(raw.map(key).sort());
  });

  // ── 4959/4960 BOM 권한 ────────────────────────────────────────────────────
  // ★ QA R04 C-1 회귀 방지 구역. 이 SP는 `@WorkingTag`로 GOTO 3분기하고 **기본 경로가 없다**.
  //   'Q'를 보내면 결과셋 자체가 없어 항상 빈 배열이 된다.

  const AUTH_EMPTY = {
    DeptName: '',
    DeptSeq: 0,
    ItemName: '',
    ItemNo: '',
    Spec: '',
    ItemClass: 0,
    AssetSeq: 0,
    ItemSeq: 0,
  };

  const authDirect = (tag: string) =>
    direct(
      '_SPDBOMDeptAuthorityQuery',
      PD_BOM_AUTHORITY_REGISTRY.defaultServiceSeq,
      PD_BOM_AUTHORITY_REGISTRY.pgmSeq,
      AUTH_EMPTY,
      tag,
    );

  it('★ registry의 조회 3종이 SP 분기 tag와 일치한다 (D/I/G)', () => {
    // registry를 고치면 여기서 깨진다 — tag를 잘못 넣으면 조용히 0건이 되므로 계약으로 고정한다.
    expect(PD_BOM_AUTHORITY_TAGS).toEqual({
      deptList: 'D',
      itemList: 'I',
      candidateList: 'G',
    });
    for (const [key, tag] of Object.entries(PD_BOM_AUTHORITY_TAGS)) {
      expect(PD_BOM_AUTHORITY_REGISTRY.queries[key]?.workingTag).toBe(tag);
    }
    // 세 조회 모두 같은 SP·같은 봉투를 쓴다(분기만 다름)
    for (const key of Object.keys(PD_BOM_AUTHORITY_TAGS)) {
      const def = PD_BOM_AUTHORITY_REGISTRY.queries[key];
      expect(def.sp).toBe('_SPDBOMDeptAuthorityQuery');
      expect(def.dataBlock).toBe('DataBlock1');
    }
  });

  it('★ tag 없이(=Q) 호출하면 0건이다 — C-1의 근본 원인 고정', async () => {
    // 이게 초록이면 SP가 바뀐 것이다. 그때는 registry의 tag 전략을 재검토해야 한다.
    const q = await authDirect('Q');
    expect(q.length).toBe(0);
    // 반면 올바른 tag는 결과가 있다 → "데이터가 없어서 0건"이 아님을 같은 테스트에서 증명
    expect((await authDirect('I')).length).toBeGreaterThan(0);
  });

  it('BOM권한 D(부서): SP 직접 실행과 집합 동등 + 비어있지 않음', async () => {
    const via = await service.bomAuthorityDepts({});
    const raw = await authDirect('D');
    expect(raw.length).toBeGreaterThan(0); // 표본 공허 통과 방지 (QA R04 M-1)
    expect(via.length).toBe(raw.length);
    const key = (r: Record<string, unknown>) => JSON.stringify(r);
    expect(via.map(key).sort()).toEqual(raw.map(key).sort());
    // 출력 3컬럼 계약
    expect(Object.keys(via[0]).sort()).toEqual(
      ['DeptName', 'DeptOldSeq', 'DeptSeq'].sort(),
    );
  });

  it('BOM권한 I(품목): SP 직접 실행과 집합 동등 + 비어있지 않음', async () => {
    const via = await service.bomAuthorityItems({});
    const raw = await authDirect('I');
    expect(raw.length).toBeGreaterThan(0);
    expect(via.length).toBe(raw.length);
    const key = (r: Record<string, unknown>) => JSON.stringify(r);
    expect(via.map(key).sort()).toEqual(raw.map(key).sort());
  });

  it('BOM권한 G(후보): SP 직접 실행과 집합 동등 + 비어있지 않음', async () => {
    const via = await service.bomAuthorityCandidates({});
    const raw = await authDirect('G');
    expect(raw.length).toBeGreaterThan(0);
    expect(via.length).toBe(raw.length);
    const key = (r: Record<string, unknown>) => JSON.stringify(r);
    expect(via.map(key).sort()).toEqual(raw.map(key).sort());
  });

  it('★ G(전체 후보)는 I(권한 품목)의 상위집합이다 — 권한 테이블을 안 타는 증거', async () => {
    const items = await service.bomAuthorityItems({});
    const cands = await service.bomAuthorityCandidates({});
    expect(items.length).toBeGreaterThan(0);
    expect(cands.length).toBeGreaterThan(0);
    // G는 `_TDAItem` 직접이라 권한 없는 품목까지 포함한다 → 더 많아야 한다
    expect(cands.length).toBeGreaterThan(items.length);
    const candSeqs = new Set(cands.map((r) => String(r.ItemSeq)));
    const missing = items
      .map((r) => String(r.ItemSeq))
      .filter((s) => !candSeqs.has(s));
    expect(missing).toEqual([]);
  });

  it('★ D는 DeptSeq 필터를 무시하고 ItemSeq만 본다 (SP 원문 계약)', async () => {
    // Dept_Proc의 WHERE에는 `(@ItemSeq='' OR A.ItemSeq=@ItemSeq)` 하나뿐이다.
    // DeptSeq를 넘겨도 결과가 좁혀지지 않아야 한다 — 좁혀지면 SP가 바뀐 것이다.
    const all = await service.bomAuthorityDepts({});
    const withDept = await service.bomAuthorityDepts({ deptSeq: '1' });
    expect(all.length).toBeGreaterThan(0);
    expect(withDept.length).toBe(all.length);
  });

  // ── 6611 워크센터(간편) ───────────────────────────────────────────────────
  it('6611: SP 직접 실행과 전컬럼 일치 + 비어있지 않음 (SP ORDER BY 보존)', async () => {
    const via = await service.wcSingle({});
    expect(via.length).toBeGreaterThan(0); // 표본 공허 통과 방지 (QA R04 M-1)
    const raw = await direct(
      '_SPDROUItemProcWCSingleQuery',
      PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY.defaultServiceSeq,
      PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY.pgmSeq,
      {
        FactUnit: 0,
        UMItemClass: 0,
        ItemName: '',
        ItemNo: '',
        Spec: '',
        AssyItemName: '',
        AssyItemNo: '',
        AssySpec: '',
        ProcTypeSeq: 0,
        ProcSeq: 0,
        SMWorkcenterType: 0,
        WorkcenterSeq: 0,
      },
    );
    expect(via.length).toBe(raw.length);
    // 웹이 재정렬하지 않는다 — 구조적으로 보장(서비스에 정렬 코드 없음)
    expect(PdRouMiscService.prototype.wcSingle.toString()).not.toContain(
      '.sort(',
    );
    const key = (r: Record<string, unknown>) => JSON.stringify(r);
    expect(via.map(key).sort()).toEqual(raw.map(key).sort());
  });

  // ── 입력 검증 ─────────────────────────────────────────────────────────────
  it('배열/객체·NaN·INT32 초과는 400', async () => {
    await expect(service.factUnitItem({ itemNo: ['a'] })).rejects.toThrow(
      /itemNo/,
    );
    await expect(service.factUnitItem({ factUnit: 'abc' })).rejects.toThrow(
      /factUnit/,
    );
    await expect(
      service.factUnitItem({ factUnit: '2147483648' }),
    ).rejects.toThrow(/factUnit/);
  });

  it('★ BOM권한의 ItemName은 nvarchar(200)다 (다른 화면은 100)', async () => {
    // SP WITH 절 선언 폭이 계약이다. 화면마다 다르므로 복붙하면 조용히 틀린다.
    await expect(
      service.bomAuthorityItems({ itemName: 'x'.repeat(201) }),
    ).rejects.toThrow(/itemName/);
    // 200자는 통과해야 한다(과잉 차단 방지)
    await expect(
      service.bomAuthorityItems({ itemName: 'x'.repeat(200) }),
    ).resolves.toBeDefined();
    // 세 분기가 같은 봉투 스키마를 쓰므로 상한도 같아야 한다
    await expect(
      service.bomAuthorityCandidates({ itemName: 'x'.repeat(201) }),
    ).rejects.toThrow(/itemName/);
    await expect(
      service.bomAuthorityDepts({ itemName: 'x'.repeat(201) }),
    ).rejects.toThrow(/itemName/);
    // 반면 970은 100자 상한
    await expect(
      service.factUnitItem({ itemName: 'x'.repeat(101) }),
    ).rejects.toThrow(/itemName/);
  });
});

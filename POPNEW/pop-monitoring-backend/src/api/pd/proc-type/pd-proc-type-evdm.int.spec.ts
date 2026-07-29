// 실DB 통합 — 공정흐름유형등록_evdm(2002658). **조회 전용**.
// 전사 공통 규칙(실서버 단일기준·READ-ONLY) 적용. 이 파일은 운영 DB에 쓰지 않는다.
//
// 검증의 초점은 두 가지다.
//   ① 마스터가 표준 145와 **정말로 같은가** (registry 주석이 그렇게 주장하므로 실측으로 고정한다)
//   ② 디테일이 EVDM 확장 컬럼을 **실제로 내보내는가** — 이게 이 화면의 존재 이유다.
import * as fs from 'fs';
import * as path from 'path';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdProcTypeEvdmService, asText } from './pd-proc-type-evdm.service';
import { PD_PROC_TYPE_EVDM_REGISTRY } from './pd-proc-type-evdm.registry';
import { PD_PROC_TYPE_REGISTRY } from './pd-proc-type.registry';

jest.setTimeout(120000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('pd proc-type evdm 2002658 (int, read-only)', () => {
  let app: INestApplication | null = null;
  let service: PdProcTypeEvdmService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        PdProcTypeEvdmService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(PdProcTypeEvdmService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  /** 대조군 — 엔진을 거치지 않고 SP를 직접 실행한다. tag는 피검체와 동일하게 'Q'. */
  const directDetail = async (procTypeSeq: number) => {
    const rq = mssql.request();
    rq.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      `<ROOT><DataBlock1><ProcTypeSeq>${procTypeSeq}</ProcTypeSeq></DataBlock1></ROOT>`,
    );
    rq.input('xmlFlags', sql.Int, 2);
    rq.input('ServiceSeq', sql.Int, 2000209);
    rq.input('WorkingTag', sql.NVarChar(10), 'Q');
    rq.input('CompanySeq', sql.Int, 1);
    rq.input('LanguageSeq', sql.Int, 1);
    rq.input('UserSeq', sql.Int, 0);
    rq.input('PgmSeq', sql.Int, PD_PROC_TYPE_EVDM_REGISTRY.pgmSeq);
    const r = await rq.execute('evdm_SPDProcTypeSubQuery');
    return (r.recordset ?? []) as Record<string, unknown>[];
  };

  /**
   * 표본은 **데이터에서 결정적으로** 고른다 (전사 규칙 R6).
   * 마스터 목록 앞 N개를 훑는 방식은 실제로 실패했다 — 이름순 앞쪽에 디테일 2행 이상인 유형이
   * 없었다(전체로는 1,513/1,651 유형이 디테일을 갖는데도). 볼륨·순서로 표본을 고르면 이렇게 어긋난다.
   */
  const pickProcTypeSeq = async (minRows: number): Promise<number> => {
    const r = await mssql.request().query(`
      SELECT TOP 1 ProcTypeSeq
        FROM _TPDProcTypeItem WITH(NOLOCK)
       WHERE CompanySeq = 1
       GROUP BY ProcTypeSeq
      HAVING COUNT(*) >= ${minRows}
       ORDER BY ProcTypeSeq
    `);
    const seq = Number(
      (r.recordset[0] as { ProcTypeSeq?: number } | undefined)?.ProcTypeSeq ??
        0,
    );
    expect(seq).toBeGreaterThan(0); // 표본이 없으면 이후 단언이 공허 통과한다
    return seq;
  };

  it('검증 대상 DB가 앱 대상 DB와 동일하다 (전사 규칙 R1/R3)', async () => {
    const r = await mssql
      .request()
      .query('SELECT @@SERVERNAME AS srv, DB_NAME() AS db');
    const { srv, db } = r.recordset[0] as { srv: string; db: string };
    expect(String(srv).toUpperCase()).toBe('ERP-DB-MAIN');
    expect(String(db).toUpperCase()).toBe('EVDM');
  });

  it('registry가 추출기 JSON과 일치하고 provenance가 운영이다', () => {
    const p = path.resolve(
      __dirname,
      '../../../../../pop-monitoring-frontend/screen-config/pd-meta/pd-base-proc-type-evdm.json',
    );
    expect(fs.existsSync(p)).toBe(true);
    const cfg = JSON.parse(fs.readFileSync(p, 'utf-8')) as {
      pgmSeq: number;
      actions: { event: string; steps: { sp: string; serviceSeq: number }[] }[];
      _provenance?: { server: string };
    };
    expect(cfg.pgmSeq).toBe(PD_PROC_TYPE_EVDM_REGISTRY.pgmSeq);
    expect(cfg._provenance?.server).toBe('ERP-DB-MAIN');

    const qa = cfg.actions.find((a) => a.event === '조회');
    expect(qa!.steps[0].sp).toBe(PD_PROC_TYPE_EVDM_REGISTRY.queries.list.sp);
    expect(qa!.steps[0].serviceSeq).toBe(
      PD_PROC_TYPE_EVDM_REGISTRY.defaultServiceSeq,
    );
  });

  it('★ 디테일 조회는 config actions 에 없다 — 서비스 메서드에서 찾아야 했다', () => {
    const p = path.resolve(
      __dirname,
      '../../../../../pop-monitoring-frontend/screen-config/pd-meta/pd-base-proc-type-evdm.json',
    );
    const cfg = JSON.parse(fs.readFileSync(p, 'utf-8')) as {
      actions: { steps: { sp: string }[] }[];
    };
    const allSps = cfg.actions.flatMap((a) => a.steps.map((s) => s.sp));
    // 이 단언이 깨지면 = 추출기가 개선된 것이다. 그때 이 테스트와 registry 주석을 갱신하라.
    expect(allSps).not.toContain(PD_PROC_TYPE_EVDM_REGISTRY.queries.detail.sp);
  });

  it('★ 마스터 조회는 표준 145와 같은 SP·ServiceSeq를 쓴다 (registry 주장 고정)', () => {
    expect(PD_PROC_TYPE_EVDM_REGISTRY.queries.list.sp).toBe(
      PD_PROC_TYPE_REGISTRY.queries.list.sp,
    );
    expect(PD_PROC_TYPE_EVDM_REGISTRY.defaultServiceSeq).toBe(
      PD_PROC_TYPE_REGISTRY.defaultServiceSeq,
    );
    // 화면은 별개여야 한다 — 같아지면 두 화면을 구분할 수 없다
    expect(PD_PROC_TYPE_EVDM_REGISTRY.pgmSeq).not.toBe(
      PD_PROC_TYPE_REGISTRY.pgmSeq,
    );
  });

  it('마스터 목록이 조회되고 ProcTypeName 오름차순으로 정렬된다', async () => {
    const rows = await service.list({});
    expect(rows.length).toBeGreaterThan(0); // 표본 없으면 이후 단언이 공허 통과한다
    // ★ String() 대신 asText() — SP 결과행은 unknown 이라 객체가 섞이면
    //   '[object Object]' 로 뭉개져 정렬 단언이 조용히 통과한다(서비스와 같은 헬퍼를 쓴다).
    const names = rows.map((r) => asText(r.ProcTypeName));
    expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  });

  it('마스터 접두 검색이 결과를 좁힌다', async () => {
    const all = await service.list({});
    const head = asText(all[0].ProcTypeName).slice(0, 1);
    expect(head.length).toBe(1);
    const filtered = await service.list({ procTypeName: head });
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.length).toBeLessThanOrEqual(all.length);
  });

  it('procTypeSeq 없이 디테일을 부르면 400 (조용한 0건 대신 실패로 알린다)', async () => {
    await expect(service.detail({})).rejects.toThrow(/procTypeSeq/);
    await expect(service.detail({ procTypeSeq: '0' })).rejects.toThrow(
      /procTypeSeq/,
    );
  });

  it('★ 디테일이 EVDM 확장 컬럼을 내보낸다 (이 화면의 존재 이유)', async () => {
    const seq = await pickProcTypeSeq(1);
    const rows = await service.detail({ procTypeSeq: String(seq) });
    expect(rows.length).toBeGreaterThan(0);

    const cols = Object.keys(rows[0]);
    // 표준 145 그리드엔 없고 EVDM 화면에만 있는 컬럼.
    // 원천도 다르다 — `evdm_TPDProcTypeItemSub` LEFT JOIN (SP 원문 실측).
    // 마스터 조회 SP(`_SPDProcTypeQuery`)는 이 컬럼을 단 한 번도 내보내지 않는다.
    expect(cols).toEqual(
      expect.arrayContaining(['StdWorkTime', 'WCName', 'BizUnit', 'WC']),
    );
    expect(cols).toEqual(expect.arrayContaining(['ProcNo', 'ProcTypeSeq']));
  });

  it('★ 디테일은 SP 정렬(ProcNo)을 보존한다 — 웹이 재정렬하지 않는다', async () => {
    const seq = await pickProcTypeSeq(2);
    const rows = await service.detail({ procTypeSeq: String(seq) });
    expect(rows.length).toBeGreaterThanOrEqual(2);

    const direct = await directDetail(seq);
    // 엔진 경유 결과가 SP 직접 실행과 **행 순서까지** 같아야 한다
    expect(rows.map((r) => r.ProcNo)).toEqual(direct.map((r) => r.ProcNo));
    expect(rows.length).toBe(direct.length);
  });

  it('디테일 전셀이 SP 직접 실행과 일치한다 (엔진 경유로 값이 변형되지 않는다)', async () => {
    const seq = await pickProcTypeSeq(2);
    const rows = await service.detail({ procTypeSeq: String(seq) });
    const direct = await directDetail(seq);
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).toEqual(JSON.stringify(direct));
  });
});

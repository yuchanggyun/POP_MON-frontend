// 실DB 통합 — 공정흐름유형등록(145). **조회 전용** (저장은 ARCH 판단 대기로 미구현).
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
import { PdProcTypeService, asText } from './pd-proc-type.service';
import {
  PD_PROC_TYPE_REGISTRY,
  PD_PROC_TYPE_COLUMN_LIMITS,
} from './pd-proc-type.registry';

jest.setTimeout(120000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('pd proc-type 145 (int, read-only)', () => {
  let app: INestApplication | null = null;
  let service: PdProcTypeService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        PdProcTypeService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(PdProcTypeService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  const direct = async (procTypeName = '') => {
    const rq = mssql.request();
    rq.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      `<ROOT><DataBlock1><ProcTypeName>${procTypeName}</ProcTypeName></DataBlock1></ROOT>`,
    );
    rq.input('xmlFlags', sql.Int, 2);
    rq.input('ServiceSeq', sql.Int, PD_PROC_TYPE_REGISTRY.defaultServiceSeq);
    rq.input('WorkingTag', sql.NVarChar(10), 'Q');
    rq.input('CompanySeq', sql.Int, 1);
    rq.input('LanguageSeq', sql.Int, 1);
    rq.input('UserSeq', sql.Int, 0);
    rq.input('PgmSeq', sql.Int, PD_PROC_TYPE_REGISTRY.pgmSeq);
    const r = await rq.execute('_SPDProcTypeQuery');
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

  it('registry가 추출기 JSON과 드리프트 없다 + provenance가 운영이다', () => {
    const p = path.resolve(
      __dirname,
      '../../../../../pop-monitoring-frontend/screen-config/pd-meta/pd-base-proc-type.json',
    );
    expect(fs.existsSync(p)).toBe(true);
    const cfg = JSON.parse(fs.readFileSync(p, 'utf-8')) as {
      pgmSeq: number;
      actions: { event: string; steps: { sp: string; serviceSeq: number }[] }[];
      _provenance?: { server: string };
    };
    expect(cfg.pgmSeq).toBe(PD_PROC_TYPE_REGISTRY.pgmSeq);
    expect(cfg._provenance?.server).toBe('ERP-DB-MAIN');

    const qa = cfg.actions.find((a) => a.event === '조회');
    expect(qa!.steps.map((s) => s.sp)).toEqual([
      PD_PROC_TYPE_REGISTRY.queries.list.sp,
    ]);
    // ★ inner 929여야 한다(outer 933 아님)
    expect(qa!.steps[0].serviceSeq).toBe(
      PD_PROC_TYPE_REGISTRY.defaultServiceSeq,
    );
  });

  it('★ 저장 체인은 아직 등록하지 않는다 (ARCH 판단 대기)', () => {
    // `_SPDProcTypeSave`가 한 봉투에서 DataBlock1/2를 둘 다 읽고,
    // 마스터 삭제 시 `_TPDProcTypeItem` 계단삭제 + `_TPDROUItemProcRev` 갱신까지 한다.
    // 현재 엔진 계약(체인당 블록 1개)으로 원본 동등을 보장할 수 없어 의도적으로 비워 둔다.
    // 판단이 끝나 저장을 붙이면 이 테스트가 깨지고, 그때 검증 범위를 함께 갱신하게 된다.
    expect(Object.keys(PD_PROC_TYPE_REGISTRY.chains)).toHaveLength(0);
  });

  it('list = _SPDProcTypeQuery 전컬럼 일치 (SP에 ORDER BY 없어 웹이 정렬)', async () => {
    const via = await service.list({});
    const raw = await direct('');
    expect(via.length).toBe(raw.length);
    expect(via.length).toBeGreaterThan(0);

    const sorted = [...raw].sort(
      (a, b) =>
        asText(a.ProcTypeName).localeCompare(asText(b.ProcTypeName)) ||
        Number(a.ProcTypeSeq) - Number(b.ProcTypeSeq),
    );
    via.forEach((r, i) => expect(r).toEqual(sorted[i]));
  });

  it('list는 CompanySeq=1 스코프 (행수는 DB에서 실측 대조)', async () => {
    const via = await service.list({});
    const cnt = await mssql
      .request()
      .query('SELECT COUNT(*) AS n FROM _TPDProcType WHERE CompanySeq = 1');
    expect(via.length).toBe(Number(cnt.recordset[0].n));
  });

  it('ProcTypeName 접두 검색이 결과를 좁힌다 (메타문자 없는 표본)', async () => {
    const all = await service.list({});
    const sample = all
      .map((r) => asText(r.ProcTypeName))
      .find((n) => n.length >= 2 && !/[%_[\]]/.test(n));
    expect(sample).toBeDefined();

    const prefix = sample!.slice(0, 2);
    const via = await service.list({ procTypeName: prefix });
    expect(via.length).toBeGreaterThan(0);
    via.forEach((r) =>
      expect(asText(r.ProcTypeName).startsWith(prefix)).toBe(true),
    );
    expect(via.length).toBe((await direct(prefix)).length);
  });

  it('컬럼 폭 상수가 sys.columns 실제 문자수와 일치한다', async () => {
    const r = await mssql.request().query(
      `SELECT c.name,
              CASE WHEN c.max_length = -1 THEN -1
                   WHEN TYPE_NAME(c.user_type_id) IN ('nvarchar','nchar')
                        THEN c.max_length / 2
                   ELSE c.max_length END AS chars
         FROM sys.columns c
        WHERE c.object_id = OBJECT_ID('_TPDProcType')`,
    );
    const actual = new Map(
      (r.recordset as { name: string; chars: number }[]).map((x) => [
        x.name.trim(),
        Number(x.chars),
      ]),
    );
    for (const [col, limit] of Object.entries(PD_PROC_TYPE_COLUMN_LIMITS)) {
      expect(`${col}=${limit}`).toBe(`${col}=${actual.get(col)}`);
    }
  });

  it('★ 삭제가드가 969와 같은 테이블을 공유한다 (_TPDROUItemProcRev)', async () => {
    // 145 삭제 → `_TPDROUItemProcRev` 참조 검사. 969가 쓰는 바로 그 테이블이다.
    // 두 화면이 서로를 막으므로 게이트 개방 시 함께 판단해야 한다.
    const r = await mssql.request().query(
      `SELECT RTRIM(UseTableName) AS t, RTRIM(UseColumnName) AS c
         FROM _TCOMCodeDeleteCheck
        WHERE TableName = '_TPDProcType' AND IsCheck = '1'`,
    );
    const rows = r.recordset as { t: string; c: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0].t).toBe('_TPDROUItemProcRev');
    expect(rows[0].c).toBe('ProcTypeSeq'); // 단일키 (969는 복합키였다)
  });

  it('쿼리 파라미터 배열/객체·길이초과는 400', async () => {
    await expect(service.list({ procTypeName: ['a', 'b'] })).rejects.toThrow(
      /procTypeName/,
    );
    await expect(
      service.list({ procTypeName: 'x'.repeat(81) }),
    ).rejects.toThrow(/procTypeName/); // SP WITH 절 NVARCHAR(80)
  });
});

// 실DB 통합 — 공정흐름유형등록(145). 조회 + **저장 계약**(ARCH-03 판정 반영 2026-07-29).
// 전사 공통 규칙(실서버 단일기준·READ-ONLY) 적용.
//
// ★ 이 파일은 **운영 DB에 쓰지 않는다.** 저장은 계약(체인·봉투블록·SP 실재·메타 스키마)만
//   대조한다. 실행 검증은 게이트를 열어야 하고 그건 사장 결재 사항이다.
//   게이트가 실제로 막는지는 `pd-proc-type.save.spec.ts`(단위)가 검증한다 —
//   거기선 executor를 목으로 두고 **SP가 한 번도 안 불렸음**까지 단언한다.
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

  it('★ 저장 체인 2개가 등록돼 있다 (ARCH-03 판정 후 추가, 2026-07-29)', () => {
    // 이전 판은 `chains: {}`를 단언하며 "ARCH 판단 대기"라고 적었다.
    // 판정 결과 ①다중블록은 문제가 아니었고(Save SP가 DataBlock2를 **읽지 않는다**)
    // ②계단삭제 위험은 **태그별 분할 개방**으로 대응하기로 했다.
    // 게이트·태그 동작은 `pd-proc-type.save.spec.ts`(단위, DB 불필요)가 검증한다.
    expect(Object.keys(PD_PROC_TYPE_REGISTRY.chains).sort()).toEqual([
      'saveItem',
      'saveMaster',
    ]);
  });

  it('★ 봉투 블록 계약이 SP 원문과 일치한다 (마스터 DB1 / 아이템 DB2)', () => {
    // 마스터를 DataBlock2로 보내면 실테이블 조인 행이 누적되고 로그가 중복된다.
    // **빈 쪽이 원본 동등**이라 직관과 반대다 — 여기를 고치기 전에 registry 주석을 읽어라.
    expect(PD_PROC_TYPE_REGISTRY.chainDataBlocks).toEqual({
      saveMaster: 'DataBlock1',
      saveItem: 'DataBlock2',
    });
  });

  it('★ 저장 체인이 참조하는 SP 4본이 운영 DB에 실재한다', async () => {
    // registry에 오타가 있어도 게이트가 닫혀 있으면 조회 테스트로는 절대 안 잡힌다.
    // 이름을 실제 카탈로그와 대조해 둔다(존재 판정은 R9에 따라 `object_id`로 한다).
    const sps = Object.values(PD_PROC_TYPE_REGISTRY.chains)
      .flat()
      .map((s) => s.sp);
    expect(sps).toHaveLength(4);
    for (const sp of sps) {
      const r = await mssql
        .request()
        .input('n', sql.NVarChar(200), sp)
        .query('SELECT OBJECT_ID(@n) AS id');
      expect(`${sp}:${r.recordset[0].id === null ? 'MISSING' : 'OK'}`).toBe(
        `${sp}:OK`,
      );
    }
  });

  it('★ 저장 봉투 스키마가 메타에 존재한다 (929 · DataBlock1/2)', async () => {
    // `_SCAOpenXmlToTemp`는 `_TCAServiceDataBlockSQL`에서 스키마를 읽는다.
    // 그 행이 없으면 임시테이블에 컬럼이 안 붙어 Save SP의 INSERT가 깨진다.
    // 메타는 별도 DB(EVDMCommon)에 있다 — 앱은 EVDM에 붙으므로 3-part 이름으로 읽는다.
    const r = await mssql
      .request()
      .input('svc', sql.Int, PD_PROC_TYPE_REGISTRY.defaultServiceSeq)
      .query(
        `SELECT DataBlock FROM EVDMCommon.dbo._TCAServiceDataBlockSQL
          WHERE ServiceSeq = @svc ORDER BY DataBlock`,
      );
    const blocks = (r.recordset as { DataBlock: string }[]).map((x) =>
      String(x.DataBlock).trim(),
    );
    expect(blocks).toEqual(
      expect.arrayContaining(['DataBlock1', 'DataBlock2']),
    );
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

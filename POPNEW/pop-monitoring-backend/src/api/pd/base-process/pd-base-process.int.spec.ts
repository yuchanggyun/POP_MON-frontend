// 실DB 통합(공정명등록 원본 3590): 서비스 결과 ↔ SP 직접 실행 전컬럼 동등성 + 삭제가드 정확성.
// ★ 쓰기 없음(조회 전용). NET-ZERO(A→U→D)는 운영 DB 쓰기라 별도 승인 후 수행.
//
// 부트스트랩은 POP 화면3 int spec(base-process.int.spec.ts) 준거:
//   MssqlService 는 PinoLogger 의존 → MssqlModule 아닌 provider 직결 + 스텁 로거 + app.init().
import * as fs from 'fs';
import * as path from 'path';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdBaseProcessRepository } from './pd-base-process.repository';
import { PdBaseProcessService, asText } from './pd-base-process.service';
import { PD_BASE_PROCESS_COLUMN_LIMITS } from './dto/save.dto';
import {
  PD_BASE_PROCESS_REGISTRY,
  PD_BASE_PROCESS_DELETE_GUARD_TABLES,
} from './pd-base-process.registry';

jest.setTimeout(60000);

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('pd base-process 3590 (int, read-only)', () => {
  let app: INestApplication | null = null;
  let service: PdBaseProcessService;
  let repo: PdBaseProcessRepository;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MetaCrudExecutor,
        PdBaseProcessRepository,
        PdBaseProcessService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    service = moduleRef.get(PdBaseProcessService);
    repo = moduleRef.get(PdBaseProcessRepository);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  /** 원본 SP를 registry와 동일한 표준 8파라미터로 직접 실행 */
  const directQuery = async (procName = '') => {
    const rq = mssql.request();
    rq.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      `<ROOT><DataBlock1><ProcName>${procName}</ProcName></DataBlock1></ROOT>`,
    );
    rq.input('xmlFlags', sql.Int, 2);
    rq.input('ServiceSeq', sql.Int, PD_BASE_PROCESS_REGISTRY.defaultServiceSeq);
    rq.input('WorkingTag', sql.NVarChar(10), 'Q');
    rq.input('CompanySeq', sql.Int, 1);
    rq.input('LanguageSeq', sql.Int, 1);
    rq.input('UserSeq', sql.Int, 0);
    rq.input('PgmSeq', sql.Int, PD_BASE_PROCESS_REGISTRY.pgmSeq);
    const direct = await rq.execute('_SPDBaseProcessQuery');
    return (direct.recordset ?? []) as Record<string, unknown>[];
  };

  it('list = _SPDBaseProcessQuery 전컬럼 일치 (IsDeletable 제외)', async () => {
    const via = await service.list('', false);
    const direct = [...(await directQuery())].sort(
      (a, b) =>
        asText(a.ProcName).localeCompare(asText(b.ProcName)) ||
        Number(a.ProcSeq) - Number(b.ProcSeq),
    );

    expect(via.length).toBe(direct.length);
    expect(via.length).toBeGreaterThan(0);
    via.forEach((r, i) => {
      // IsDeletable은 웹이 덧붙인 파생 필드 → 동등성 비교에서 제외
      const raw: Record<string, unknown> = { ...r };
      delete raw.IsDeletable;
      expect(raw).toEqual(direct[i]);
    });
  });

  // QA R01 #12 — 제목에 수치를 박아두면(구 "실측 699행") 개발DB 수치가 화석으로 남는다.
  // 실제 단언은 DB에서 세므로 제목에서 수치를 뺀다.
  it('list는 CompanySeq=1 스코프 (행수는 DB에서 실측 대조)', async () => {
    const via = await service.list('', false);
    const cnt = await mssql
      .request()
      .query('SELECT COUNT(*) AS n FROM _TPDBaseProcess WHERE CompanySeq = 1');
    expect(via.length).toBe(Number(cnt.recordset[0].n));
    expect(via.length).toBeGreaterThan(0);
  });

  // ★ QA R02-10 — 이전 버전은 기대값을 서비스와 **같은 `localeCompare`**로 만들어 비교했다.
  //   자기참조라 정렬 규칙을 어떻게 바꿔도(예: 로케일 고정) 항상 그린이었다.
  //   → 정렬 규칙에 의존하지 않는 **불변 성질**과, 로케일 무관하게 고정된 **소표본 기대 배열**로 검증한다.
  it('SP에 ORDER BY가 없으므로 서비스가 ProcName 오름차순을 보장한다', async () => {
    const via = await service.list('', false);
    const names = via.map((r) => asText(r.ProcName));
    expect(names.length).toBeGreaterThan(0);

    // (1) 자기참조 없는 불변식: 인접 쌍이 역전되지 않는다 (ProcName 동률은 ProcSeq 오름차순)
    for (let i = 1; i < via.length; i++) {
      const prev = asText(via[i - 1].ProcName);
      const cur = asText(via[i].ProcName);
      const cmp = prev.localeCompare(cur);
      if (cmp === 0) {
        expect(Number(via[i - 1].ProcSeq)).toBeLessThan(Number(via[i].ProcSeq));
      } else {
        expect(cmp).toBeLessThan(0);
      }
    }

    // (2) 자기참조 없는 교차검증 — **대문자/숫자 ASCII만** 골라 비교한다.
    //     이 부분집합에서는 UTF-16 코드유닛 정렬과 로케일 정렬의 결과가 일치하므로,
    //     `localeCompare`를 쓰지 않는 기본 `.sort()`를 기대값으로 삼을 수 있다.
    //     (대소문자가 섞이면 코드유닛은 'B' < 'a', 로케일은 'a' < 'B'로 갈려 비교가 성립하지 않는다)
    //     서비스가 정렬을 빠뜨리거나 역순으로 바꾸면 여기서 깨진다.
    const upperAscii = names.filter((n) => /^[A-Z0-9][A-Z0-9 ._/-]*$/.test(n));
    if (upperAscii.length >= 2) {
      expect(upperAscii).toEqual([...upperAscii].sort());
    }
  });

  it('procName 검색은 접두 LIKE로 동작한다 (메타문자 없는 표본)', async () => {
    const all = await service.list('', false);
    // QA R01 #12(공허 통과 방지) — 표본을 우연에 맡기지 않고 LIKE 메타문자(% _ [)가
    // 없는 행을 결정적으로 고른다. 메타문자 케이스는 아래 별도 테스트가 다룬다.
    const sample = all
      .map((r) => asText(r.ProcName))
      .find((n) => n.length >= 2 && !/[%_[\]]/.test(n));
    expect(sample).toBeDefined();
    const prefix = sample!.slice(0, 2);

    const via = await service.list(prefix, false);
    expect(via.length).toBeGreaterThan(0);
    via.forEach((r) =>
      expect(asText(r.ProcName).startsWith(prefix)).toBe(true),
    );

    const direct = await directQuery(prefix);
    expect(via.length).toBe(direct.length);
  });

  // ★ QA R01 #11 — 검토 결과 **원본 동작 유지가 정답**이라 판단하고 그 사실을 고정한다.
  //   원본 `_SPDBaseProcessQuery`는 `ProcName LIKE @ProcName + '%'`이고 ESCAPE 절이 없다.
  //   따라서 `_` `[` 는 와일드카드로 동작한다 — 제뉴인 원본 화면도 SP가 같아 동일하게 동작한다.
  //   실측(운영DB, CompanySeq=1): '제관_' → 123행 중 122행이 접두 불일치.
  //   ProcName에 `_` 포함 319행 / `[` 포함 17행 / `%` 0행.
  //   웹에서 임의로 이스케이프하면 **검수기준 #3(원본 동등성)을 깨뜨리므로** 바꾸지 않는다.
  //   대신 "웹이 원본과 같게 동작한다"를 단언해 향후 누군가 무심코 바꾸면 깨지게 한다.
  it('LIKE 메타문자는 원본 SP와 동일하게 와일드카드로 동작한다(원본 동등성 고정)', async () => {
    const all = await service.list('', false);
    const names = all.map((r) => asText(r.ProcName));

    // 표본을 우연에 맡기지 않는다. `X_` 형태 키워드의 기대 결과를 **데이터에서 직접 계산**한다.
    // LIKE 'X_%' 는 "X로 시작하고 최소 2글자" 전부에 매칭된다(`_` = 임의 1문자).
    // → 가장 많은 이름을 가진 첫 글자를 골라 검증 표본이 비지 않게 한다.
    const byFirst = new Map<string, number>();
    for (const n of names) {
      if (n.length >= 2) byFirst.set(n[0], (byFirst.get(n[0]) ?? 0) + 1);
    }
    const first = [...byFirst.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    expect(first).toBeDefined();

    const keyword = `${first}_`;
    const expected = names
      .filter((n) => n.length >= 2 && n[0] === first)
      .sort();

    const via = await service.list(keyword, false);
    const direct = await directQuery(keyword);

    // 1) 웹 == 원본 SP
    expect(via.length).toBe(direct.length);
    // 2) 결과 == "X로 시작하는 2글자 이상 전부" = `_`가 와일드카드로 동작했다는 증거.
    //    누군가 웹에서 `_`를 이스케이프하면 리터럴 'X_' 접두만 남아 이 단언이 깨진다.
    expect(via.map((r) => asText(r.ProcName)).sort()).toEqual(expected);
    // 3) 공허 통과 방지 — 표본이 실제로 존재해야 한다
    expect(expected.length).toBeGreaterThan(0);
  });

  // ★ 아래 3건은 "조회 동등성만으로는 절대 안 잡히는" 쓰기 경로 계약을 고정한다.
  //   _SPDBaseProcessQuery는 @ServiceSeq를 아예 쓰지 않아, defaultServiceSeq가 틀려도 조회는 통과한다.
  //   반면 Check/Save는 _SCAOpenXmlToTemp(@ServiceSeq)로 봉투 스키마를 찾으므로 틀리면 쓰기가 깨진다.
  //
  //   ※ QA R02-4 정정 — 이전 주석의 "메타 테이블은 백엔드 커넥션에서 보이지 않는다"는 **사실이 아니다.**
  //     백엔드 계정으로 운영 `EVDMCommon.dbo._TCAServiceMethodKWF`를 직접 읽을 수 있다.
  //     보이지 않았던 건 기본 DB(EVDM)에 없었을 뿐, DB명을 명시하면 접근된다.
  //   대조 소스인 screen-config JSON도 최초엔 **개발 DB 산출물**이었다(ksystem_cli/config.json → ERP-DEV).
  //     2026-07-28 운영 메타DB(ERP-DB-MAIN/EVDMCommon)에서 재생성해 교체했다.
  //   → docs/pop-meta-crud/INDEX.md "M2 착수 게이트 §6 registry↔추출 JSON 드리프트"가 요구한 방식.
  //   재생성: python ksystem_cli/scripts/extract_pd_screen.py (앱 대상 DB 고정 + _provenance 기록)
  it('registry가 추출기 JSON(ERP 메타 독립 소스)과 드리프트 없다', () => {
    const cfgPath = path.resolve(
      __dirname,
      '../../../../../pop-monitoring-frontend/screen-config/pd-meta/pd-base-process.json',
    );
    expect(fs.existsSync(cfgPath)).toBe(true);
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
      pgmSeq: number;
      actions: { event: string; steps: { sp: string; serviceSeq: number }[] }[];
    };

    // 1) PgmSeq 일치
    expect(cfg.pgmSeq).toBe(PD_BASE_PROCESS_REGISTRY.pgmSeq);

    // 2) 조회 SP 일치
    const queryAction = cfg.actions.find((a) => a.event === '조회');
    expect(queryAction).toBeDefined();
    expect(queryAction!.steps.map((s) => s.sp)).toEqual([
      PD_BASE_PROCESS_REGISTRY.queries.masterList.sp,
    ]);

    // 3) 저장 체인 SP와 **순서**(Check → Save) 일치
    const saveAction = cfg.actions.find((a) => a.event === '저장');
    expect(saveAction).toBeDefined();
    expect(saveAction!.steps.map((s) => s.sp)).toEqual(
      PD_BASE_PROCESS_REGISTRY.chains.saveMaster.map((s) => s.sp),
    );

    // 4) defaultServiceSeq = SP를 실제로 소유한 inner 서비스 (outer 3049 아님)
    const svcSeqs = new Set(
      cfg.actions.flatMap((a) => a.steps.map((s) => s.serviceSeq)),
    );
    expect(svcSeqs.size).toBe(1);
    expect(PD_BASE_PROCESS_REGISTRY.defaultServiceSeq).toBe([...svcSeqs][0]);
  });

  // ★ QA R02-13 — 드리프트 테스트가 "registry에 있는 것"만 보면 **없는 것**을 못 잡는다.
  //   미전환 4건을 명시적으로 단언해, 나중에 누가 전환하면 이 테스트가 깨져 기록을 갱신하게 만든다.
  it('미전환 격차가 문서화된 그대로다 (전환하면 깨져서 기록을 강제한다)', () => {
    const cfgPath = path.resolve(
      __dirname,
      '../../../../../pop-monitoring-frontend/screen-config/pd-meta/pd-base-process.json',
    );
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
      actions: { event: string }[];
      lua: { methodName: string }[];
      grids: { columns: { dataField: string; cellType: number }[] }[];
    };

    // 1) 원본에는 '시트삭제' 이벤트가 있으나 registry는 이를 별도 체인으로 노출하지 않는다
    expect(cfg.actions.some((a) => a.event === '시트삭제')).toBe(true);
    expect(Object.keys(PD_BASE_PROCESS_REGISTRY.chains)).toEqual([
      'saveMaster',
    ]);

    // 2) Lua 3건 — 전부 파일첨부 전용이며 웹은 재현하지 않는다
    expect(cfg.lua.map((l) => l.methodName).sort()).toEqual([
      'AKFileUpDown',
      'Compleate',
      'DelFile',
    ]);

    // 3) btnDelFile(cellType 5, 파일삭제 버튼셀) — 미전환
    const btn = cfg.grids[0].columns.find((c) => c.dataField === 'btnDelFile');
    expect(btn).toBeDefined();
    expect(btn!.cellType).toBe(5);
  });

  it('defaultServiceSeq에 DataBlock1 봉투 스키마가 실제로 존재한다', async () => {
    const r = await mssql
      .request()
      .input('svc', PD_BASE_PROCESS_REGISTRY.defaultServiceSeq)
      .query(
        `SELECT COUNT(*) AS n FROM _TCAServiceDataBlockSQL
          WHERE ServiceSeq = @svc AND DataBlock = 'DataBlock1'`,
      );
    // 없으면 Check/Save가 _SCAOpenXmlToTemp에서 임시테이블 생성에 실패한다
    expect(Number(r.recordset[0].n)).toBe(1);
  });

  // ★ QA R01 #1 재발 방지 — max_length(바이트)를 문자수로 오독하면 무음 잘림이 난다.
  //   DTO 상한을 코드에 박아두는 대신, 매 실행 sys.columns 실측치와 대조해 어긋나면 깨뜨린다.
  it('DTO 길이 상한 == sys.columns 실제 문자수 (max_length ÷ 2)', async () => {
    const r = await mssql.request().query(
      `SELECT c.name,
              TYPE_NAME(c.user_type_id) AS ty,
              c.max_length AS bytes,
              CASE WHEN c.max_length = -1 THEN -1
                   WHEN TYPE_NAME(c.user_type_id) IN ('nvarchar','nchar')
                        THEN c.max_length / 2
                   ELSE c.max_length END AS chars
         FROM sys.columns c
        WHERE c.object_id = OBJECT_ID('_TPDBaseProcess')`,
    );
    const actual = new Map(
      (r.recordset as { name: string; chars: number }[]).map((x) => [
        x.name.trim(),
        Number(x.chars),
      ]),
    );

    for (const [col, limit] of Object.entries(PD_BASE_PROCESS_COLUMN_LIMITS)) {
      expect(actual.has(col)).toBe(true);
      expect(`${col}=${limit}`).toBe(`${col}=${actual.get(col)}`);
    }
  });

  it('실데이터가 DTO 상한을 넘지 않는다 (상한이 과소면 기존 데이터 수정이 막힌다)', async () => {
    const r = await mssql.request().query(
      `SELECT MAX(LEN(ProcName)) AS n, MAX(LEN(ISNULL(Remark,''))) AS rm,
              MAX(LEN(ISNULL(FileName,''))) AS fn
         FROM _TPDBaseProcess WHERE CompanySeq = 1`,
    );
    const row = r.recordset[0] as { n: number; rm: number; fn: number };
    expect(Number(row.n)).toBeLessThanOrEqual(
      PD_BASE_PROCESS_COLUMN_LIMITS.ProcName,
    );
    expect(Number(row.rm)).toBeLessThanOrEqual(
      PD_BASE_PROCESS_COLUMN_LIMITS.Remark,
    );
    expect(Number(row.fn)).toBeLessThanOrEqual(
      PD_BASE_PROCESS_COLUMN_LIMITS.FileName,
    );
  });

  it('검증 대상 DB가 앱 대상 DB와 동일하다 (QA R01 #3 재발 차단)', async () => {
    const r = await mssql
      .request()
      .query('SELECT @@SERVERNAME AS srv, DB_NAME() AS db');
    const { srv, db } = r.recordset[0] as { srv: string; db: string };
    // 개발DB(ERP-DEV/EVDMDEV)에서 측정한 수치를 운영 기준으로 보고하던 사고가 있었다.
    expect(String(srv).toUpperCase()).toBe('ERP-DB-MAIN');
    expect(String(db).toUpperCase()).toBe('EVDM');
  });

  // ★ QA R01 #8 → R02-6 재정정.
  //   R01에서 나는 SP 커서의 `(IsCheck='1' OR IsUpdateCheck='1')`에 기준을 맞췄는데, **틀렸다**.
  //   커서는 두 플래그를 함께 순회하지만 본문에서 갈라진다:
  //     `IF @IsCheck='1'`       → **삭제(D)** 차단
  //     `IF @IsUpdateCheck='1'` → **수정(U)** 차단
  //   우리 `IsDeletable`은 삭제 가능 여부이므로 기준은 `IsCheck='1'`이 맞다.
  //   OR로 맞추면 "수정만 막히는" 가드까지 삭제 불가로 잡아 UI가 멀쩡한 행을 잠근다.
  //   (현재 _TPDBaseProcess는 22건 전부 IsCheck='1'/IsUpdateCheck=NULL이라 결과는 같지만,
  //    기준 자체가 틀리면 다른 화면으로 복제될 때 그대로 사고가 된다)
  it('삭제가드 목록이 SP의 삭제 분기 기준(IsCheck=1)과 일치한다', async () => {
    const r = await mssql.request().query(
      `SELECT RTRIM(UseTableName) AS t FROM _TCOMCodeDeleteCheck
         WHERE TableName = '_TPDBaseProcess' AND IsCheck = '1'`,
    );
    const live = (r.recordset as { t: string }[]).map((x) => x.t).sort();
    expect(live).toEqual([...PD_BASE_PROCESS_DELETE_GUARD_TABLES].sort());
  });

  it('IsDeletable = 어느 가드 테이블에도 참조되지 않은 행 (SQL 재계산과 일치)', async () => {
    const via = await service.list('', true);

    const conds = PD_BASE_PROCESS_DELETE_GUARD_TABLES.map(
      (t) =>
        `EXISTS (SELECT 1 FROM ${t} X WHERE X.ProcSeq = A.ProcSeq AND X.CompanySeq = A.CompanySeq)`,
    ).join(' OR ');
    const r = await mssql.request().query(
      `SELECT A.ProcSeq FROM _TPDBaseProcess A
         WHERE A.CompanySeq = 1 AND (${conds})`,
    );
    const blocked = new Set(
      (r.recordset as { ProcSeq: unknown }[]).map((x) => Number(x.ProcSeq)),
    );

    // 전 행 판정 일치
    via.forEach((row) =>
      expect(row.IsDeletable).toBe(!blocked.has(Number(row.ProcSeq))),
    );

    // 공허 통과 방지: 양쪽 그룹이 실제로 존재해야 한다
    const deletable = via.filter((r2) => r2.IsDeletable).length;
    expect(deletable).toBeGreaterThan(0);
    expect(via.length - deletable).toBeGreaterThan(0);
  });

  it('withDeletable=false면 보수적으로 전부 false (헛클릭 유도 방지)', async () => {
    const via = await service.list('', false);
    expect(via.every((r) => r.IsDeletable === false)).toBe(true);
  });

  it('repository 가드 집합이 list 판정과 정합한다', async () => {
    const guarded = await repo.listGuardedProcSeqs();
    const via = await service.list('', true);
    const blockedInList = via.filter((r) => !r.IsDeletable).length;
    const blockedByRepo = via.filter((r) =>
      guarded.has(Number(r.ProcSeq)),
    ).length;
    expect(blockedInList).toBe(blockedByRepo);
  });

  it('쓰기 게이트가 닫혀 있으면 save는 403', async () => {
    // .env에 PD_BASEPROC_WRITE_ENABLED가 없으므로 기본 차단이어야 한다
    await expect(
      service.save(
        { master: [{ WorkingTag: 'A', ProcName: 'ZZ_게이트테스트' }] },
        603,
      ),
    ).rejects.toThrow(/PD_BASEPROC_WRITE_ENABLED/);
  });
});

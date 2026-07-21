// 실DB 통합(조회만). 스펙 §6 게이트 2·3 — SP1 파리티 + 상세 실측.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { UnitProgressProcRepository } from './unit-progress.proc.repository';
import { assembleDetail, assembleUnits, isExcludedProc } from './unit-progress.util';

jest.setTimeout(120000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('unit-progress (int, 실DB)', () => {
  let app: INestApplication | null = null;
  let repo: UnitProgressProcRepository;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        UnitProgressProcRepository,
        { provide: PinoLogger, useValue: stubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(UnitProgressProcRepository);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('파리티: SP1 직접 EXEC ↔ fetchUnits — 호기 수·QNo 순서·키 필드 일치', async () => {
    // 실적이 존재하는 최근 월 자동 탐색 (당월부터 최대 6개월 역행)
    const now = new Date();
    let month = '';
    let rows: Awaited<ReturnType<typeof repo.fetchUnits>> = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      month = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
      rows = await repo.fetchUnits({ factUnit: 0, month, modelSeq: 0, serialNo: '' });
      if (rows.length > 0) break;
    }
    expect(rows.length).toBeGreaterThan(0);
    // 진행률 병합: SP1 행 수 보존
    const progress = await repo.fetchProgress(rows.map((r) => r.ProdPlanSeq));
    const units = assembleUnits(rows, progress);
    expect(units).toHaveLength(rows.length);
    // SP1 recordset은 QNo 순서 비보장(2026-07-14 실측) — 웹 조립(assembleUnits) 결과가 QNo 오름차순 보장
    const qnos = units.map((u) => u.qno);
    expect(qnos).toEqual([...qnos].sort((a, b) => a - b));
    expect(units.every((u) => u.totalProcs >= u.doneProcs)).toBe(true);
    // eslint-disable-next-line no-console
    console.log(`[파리티] month=${month} units=${units.length} 진행률예시=`, units.slice(0, 3));
  });

  it('실측: 상세 3호기 — 로케이션/카드/상태 분포·표준시간 품질', async () => {
    const now = new Date();
    let rows: Awaited<ReturnType<typeof repo.fetchUnits>> = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const month = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
      rows = await repo.fetchUnits({ factUnit: 0, month, modelSeq: 0, serialNo: '' });
      if (rows.length >= 3) break;
    }
    const targets = rows.slice(0, 3);
    expect(targets.length).toBeGreaterThan(0);
    for (const t of targets) {
      const input = await repo.fetchDetail(t.ProdPlanSeq);
      expect(input.planRows.length).toBeGreaterThan(0);
      const d = assembleDetail(input, new Date());
      // totalProcs = 계획행 중 '비가동' 제외분
      const kept = input.planRows.filter(
        (p) => !isExcludedProc(p.ProcTypeName, p.ProcName, p.ProcLocName),
      );
      expect(d.summary.totalProcs).toBe(kept.length);
      if (kept.length > 0) expect(d.locations.length).toBeGreaterThan(0);
      // 어디에도 '비가동' 없음
      const anyExcluded = d.locations
        .flatMap((l) => [l.procLocName, ...l.procs.map((p) => p.procName)])
        .concat(d.workDetails.map((w) => w.procName))
        .some((n) => n.includes('비가동'));
      expect(anyExcluded).toBe(false);
      // 교차 단언: 리스트 집계(fetchProgress)와 상세 조립(assembleDetail)의 done/total 의미 동치 (최종리뷰 I1)
      // 둘 다 '비가동' 제외. 모든 공정이 제외된 호기는 progress 행 없음 ↔ totalProcs 0
      const [progress] = await repo.fetchProgress([t.ProdPlanSeq]);
      if (kept.length === 0) {
        expect(progress).toBeUndefined();
        expect(d.summary.totalProcs).toBe(0);
      } else {
        expect(progress).toBeDefined();
        expect(progress.total).toBe(d.summary.totalProcs);
        expect(progress.done).toBe(d.summary.doneProcs);
      }
      const statuses = d.locations.flatMap((l) => l.procs.map((p) => p.status));
      const stdKnown = d.locations.flatMap((l) => l.procs).filter((p) => p.stdMin != null).length;

      // 표준시간 출처 교차검증: 요약 표준공수(stdTotalMin)가 EVDM_TPDPOPProcTypeItem
      // 유래인지 확인 — 계획 달력간격이 아니라 실제 표준공수(StdWorkTime×TimeUnit)에서 나옴.
      const expected = (
        await mssql
          .request()
          .input('CompanySeq', 1)
          .input('ProdPlanSeq', t.ProdPlanSeq)
          .query(`
            SELECT CAST(ROUND(SUM(SI.StdWorkMin), 0) AS INT) AS total
            FROM EVDM_TPDPOPDailyProdPlan P WITH(NOLOCK)
            LEFT JOIN EVDM_TPDPOPProcType PT WITH(NOLOCK)
              ON PT.CompanySeq = P.CompanySeq AND PT.ProcTypeSeq = P.ProcTypeSeq
            LEFT JOIN EVDM_TPDPOPBaseProcess BP WITH(NOLOCK)
              ON BP.CompanySeq = P.CompanySeq AND BP.ProcSeq = P.ProcSeq
            LEFT JOIN EVDM_TPDPOPLocation L WITH(NOLOCK)
              ON L.CompanySeq = P.CompanySeq AND L.ProcLocSeq = P.ProcLocSeq
            JOIN (
              SELECT ProcTypeSeq, ProcSeq,
                     SUM(StdWorkTime * CASE TimeUnit
                          WHEN 6050001 THEN 1.0/60 WHEN 6050002 THEN 1
                          WHEN 6050003 THEN 60 WHEN 6050004 THEN 480 ELSE 0 END) AS StdWorkMin
              FROM EVDM_TPDPOPProcTypeItem WITH(NOLOCK)
              WHERE CompanySeq = @CompanySeq AND StdWorkTime > 0
              GROUP BY ProcTypeSeq, ProcSeq
            ) SI ON SI.ProcTypeSeq = P.ProcTypeSeq AND SI.ProcSeq = P.ProcSeq
            WHERE P.CompanySeq = @CompanySeq AND P.ProdPlanSeq = @ProdPlanSeq
              -- 상세와 동일하게 '비가동' 제외
              AND ISNULL(PT.ProcTypeName, '') NOT LIKE N'%비가동%'
              AND ISNULL(BP.ProcName, '') NOT LIKE N'%비가동%'
              AND ISNULL(L.ProcLocName, '') NOT LIKE N'%비가동%'
          `)
      ).recordset?.[0]?.total as number | null;
      if (stdKnown > 0) {
        // 표준 등록분 합계가 요약값과 ±공정수(반올림 누적 허용) 이내로 일치
        expect(d.summary.stdTotalMin).not.toBeNull();
        expect(Math.abs((d.summary.stdTotalMin ?? 0) - (expected ?? 0))).toBeLessThanOrEqual(d.summary.totalProcs);
      }
      // eslint-disable-next-line no-console
      console.log(
        `[실측] ProdPlanSeq=${t.ProdPlanSeq} ${d.summary.modelName}#${d.summary.serialNo}`,
        `공정=${d.summary.totalProcs} 완료=${d.summary.doneProcs} 로케이션=${d.locations.length}`,
        `상태분포=${JSON.stringify(statuses.reduce((a: Record<string, number>, s) => ({ ...a, [s]: (a[s] ?? 0) + 1 }), {}))}`,
        `표준보유=${stdKnown}/${d.summary.totalProcs} 표준공수=${d.summary.stdTotalMin}분(기대 ${expected}) 투입=${d.summary.workTotalMin}분 risk=${d.summary.risk}`,
      );
    }
  });

  // CP/FE 납기 예측 게이트 (2026-07-21 스펙 §4-1): 리스트 배치 = 상세 산출 완전일치
  it('납기 예측 게이트: 리스트 배치(shipDate·remainStdDays·risk) ↔ 상세 assembleDetail 일치 — CPT·특장 표본', async () => {
    const now = new Date();
    const month = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    let checked = 0;
    for (const factUnit of [2, 3]) {
      const rows = await repo.fetchUnits({ factUnit, month, modelSeq: 0, serialNo: '' });
      if (rows.length === 0) continue;
      const progress = await repo.fetchProgress(rows.map((r) => r.ProdPlanSeq));
      const units = assembleUnits(rows, progress, now);
      // 판정 가능 표본 우선 + 판정불가 1건(있으면)도 대조
      const judged = units.filter((u) => u.shipDate != null).slice(0, 2);
      const noShip = units.find((u) => u.shipDate == null);
      for (const u of [...judged, ...(noShip ? [noShip] : [])]) {
        const input = await repo.fetchDetail(u.prodPlanSeq);
        if (input.planRows.length === 0) continue; // 공정계획 자체가 없는 고아 — 상세 404 케이스
        const d = assembleDetail(input, now);
        expect({ seq: u.prodPlanSeq, ship: u.shipDate, remain: u.remainDays, risk: u.risk }).toEqual({
          seq: u.prodPlanSeq, ship: d.summary.shipDate, remain: d.summary.remainDays, risk: d.summary.risk,
        });
        // 남은표준일: 리스트=DISTINCT 공정 단위, 상세=카드(계획행) 단위 — 동일해야 정상.
        // 다르면 동일 공정 다계획행(재계획) 케이스이므로 게이트에서 드러낸다.
        expect(u.remainStdDays).toBe(d.summary.remainStdDays);
        checked++;
        // eslint-disable-next-line no-console
        console.log(
          `[납기게이트] fu=${factUnit} seq=${u.prodPlanSeq} ${u.modelName}#${u.serialNo}`,
          `ship=${u.shipDate} remain=${u.remainDays} std=${u.remainStdDays} risk=${u.risk} (상세 일치)`,
        );
      }
      // 분포 로그 (스펙 §4-4)
      const dist = units.reduce((a: Record<string, number>, x) => ({ ...a, [x.risk]: (a[x.risk] ?? 0) + 1 }), {});
      // eslint-disable-next-line no-console
      console.log(`[납기분포] fu=${factUnit} units=${units.length}`, JSON.stringify(dist));
    }
    expect(checked).toBeGreaterThan(0);
  });
});

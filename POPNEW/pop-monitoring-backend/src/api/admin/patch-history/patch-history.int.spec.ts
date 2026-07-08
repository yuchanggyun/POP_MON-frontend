// 실DB 통합(운영 .206/EVDMCommon 크로스DB, 조회만). 부트스트랩은 base-location.int.spec 준거.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { PatchHistoryRepository } from './patch-history.repository';

jest.setTimeout(30000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('patch-history repository (int)', () => {
  let app: INestApplication | null = null;
  let repo: PatchHistoryRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, PatchHistoryRepository, { provide: PinoLogger, useValue: stubLogger() }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(PatchHistoryRepository);
  });

  afterAll(async () => { if (app) await app.close(); });

  it('listWorks: 2026-07 기간에 앵커 작업(Wseq=112, 반영3/실패0) 포함', async () => {
    const rows = await repo.listWorks({ from: '2026-07-01', to: '2026-08-01' });
    const anchor = rows.find((r) => r.dbWorkSeq === 112 && r.dbPatchSeq === 2000305);
    expect(anchor).toBeDefined();
    expect(anchor!.applyCount).toBe(3);
    expect(anchor!.failCount).toBe(0);
    expect(anchor!.workName).toContain('이동요청품목조회_evdm');
    expect(typeof anchor!.startAt).toBe('string');
    expect(typeof anchor!.endAt).toBe('string');
  });

  it('listItems: 앵커 작업 상세에 FrmLGTransReqItemList_evdm(성공) 포함', async () => {
    const items = await repo.listItems(2000305, 112);
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((i) => (i.patchList ?? '').includes('FrmLGTransReqItemList_evdm'))).toBe(true);
    expect(items.every((i) => i.result === '성공' || i.result === '실패')).toBe(true);
    expect(items.every((i) => typeof i.lastDateTime === 'string')).toBe(true);
  });

  it('summary(month): 2026-07 버킷 존재, workCount>=2', async () => {
    const rows = await repo.summary({ from: '2026-01-01', to: '2026-08-01', groupBy: 'month' });
    const jul = rows.find((r) => r.bucket === '2026-07');
    expect(jul).toBeDefined();
    expect(jul!.workCount).toBeGreaterThanOrEqual(2);
  });

  it('summary(module): 모듈별 그룹 — 행 존재 + 모든 bucket 비어있지 않음(NULL 없음)', async () => {
    const rows = await repo.summary({ from: '2026-01-01', to: '2026-08-01', groupBy: 'module' });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => typeof r.bucket === 'string' && r.bucket.length > 0)).toBe(true);
  });

  it('evdmOnly=true: 작업목록 결과가 존재하고 앵커 포함', async () => {
    const rows = await repo.listWorks({ from: '2026-01-01', to: '2026-08-01', evdmOnly: true });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((r) => r.dbWorkSeq === 112)).toBe(true);
  });

  it('listModules: 분류 목록 비어있지 않음', async () => {
    const mods = await repo.listModules();
    expect(mods.length).toBeGreaterThan(0);
    expect(mods.some((m) => m.dbPatchName.length > 0)).toBe(true);
  });
});

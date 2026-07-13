// 실DB 통합(운영 조회 전용). 부트스트랩은 hed dashboard.int.spec 준거.
// FactUnit 대상은 Phase 0 게이트(frontend/analysis/waiting-phase0-evidence.md) PASS만.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { AtMonitoringService } from '../../at/assembly/monitoring/at-monitoring.service';
import { AtMonitoringRepository } from '../../at/assembly/monitoring/at-monitoring.repository';
import { AtMonitoringProcRepository } from '../../at/assembly/monitoring/at-monitoring.proc.repository';
import { MonitorWaitingService } from './monitor-waiting.service';
import { WAITING_STATUSES } from './waiting.util';

jest.setTimeout(120000);

const FACT_UNITS_UNDER_TEST = [2, 3, 4]; // Phase 0 전 사업부 PASS(analysis/waiting-phase0-evidence.md)

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('monitor waiting (int)', () => {
  let app: INestApplication | null = null;
  let service: MonitorWaitingService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        AtMonitoringService,
        AtMonitoringProcRepository,
        { provide: AtMonitoringRepository, useExisting: AtMonitoringProcRepository },
        MonitorWaitingService,
        { provide: PinoLogger, useValue: stubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(MonitorWaitingService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it.each(FACT_UNITS_UNDER_TEST)(
    'findWaiting(%i): 위치 ≥1, 카드 전원 대기 상태·waitingDays ≥0|null',
    async (factUnit) => {
      const res = await service.findWaiting(factUnit);
      expect(res.factUnit).toBe(factUnit);
      expect(res.locations.length).toBeGreaterThan(0);
      for (const loc of res.locations) {
        expect(['fab', 'asm', 'unknown']).toContain(loc.division);
      }
      for (const card of res.cards) {
        expect(WAITING_STATUSES).toContain(card.workStatusName);
        if (card.waitingDays != null) {
          expect(card.waitingDays).toBeGreaterThanOrEqual(0);
        }
      }
    },
  );
});

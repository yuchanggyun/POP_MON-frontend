import { Test } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';
import { AtMonitoringService } from '../../at/assembly/monitoring/at-monitoring.service';
import { AtMonitoringRepository } from '../../at/assembly/monitoring/at-monitoring.repository';
import { MonitorWaitingService } from './monitor-waiting.service';

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

const PROC_STATUS = {
  generatedAt: '2026-07-13T00:00:00.000Z',
  windowStart: '20250101',
  windowEnd: '20260713',
  locations: [
    { procLocSeq: 10, procLocName: '파워셀 조립' },
    { procLocSeq: 20, procLocName: 'FE 제관' },
  ],
  plans: [{
    prodPlanSeq: 1, prodPlanNo: 'AT202607010001', procLocSeq: 10,
    modelSeq: 5, modelName: 'EAP70', serialNo: '#001',
    itemSeq: 9, itemNo: 'AB136-0046C', itemName: 'POWER CELL ASSY',
    plannedQty: 1, actualQty: 0, workStatusName: '미진행',
  }],
  procs: [{
    prodPlanSeq: 1, prodPlanNo: 'AT202607010001', procLocSeq: 10,
    modelSeq: 5, modelName: 'EAP70', serialNo: '#001',
    procTypeProcNo: null, procTypeSeq: null, procTypeName: '',
    procSeq: 100, procName: '밸브조립', workStatusName: '미진행',
    procError: false, workingStDate: null, workingEndDate: null,
    startDate: '20260701', totalWorkingHour: null,
    plannedQty: 1, completedQty: 0,
  }],
  carryover: {
    freshWindowDays: 14, idleCutoffDays: 60, cutoffYmd: '20260514',
    carryoverLivePlanCount: 0, fossilPlanCount: 2, fossilRowCount: 3,
  },
};

describe('MonitorWaitingService', () => {
  const findProcStatus = jest.fn().mockResolvedValue(PROC_STATUS);
  const findLastActivityByPlan = jest
    .fn()
    .mockResolvedValue([{ ProdPlanSeq: 1, LastActivityDate: '20260706' }]);
  let service: MonitorWaitingService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        MonitorWaitingService,
        { provide: AtMonitoringService, useValue: { findProcStatus } },
        { provide: AtMonitoringRepository, useValue: { findLastActivityByPlan } },
        { provide: PinoLogger, useValue: stubLogger() },
      ],
    }).compile();
    service = moduleRef.get(MonitorWaitingService);
  });

  afterEach(() => {
    // Date.now 스파이 등 spyOn 복원 (테스트 간 시간 조작 누출 방지)
    jest.restoreAllMocks();
  });

  it('proc-status 재사용 + 활동맵으로 대기 카드/부문 위치를 조립한다', async () => {
    const res = await service.findWaiting(4);
    expect(findProcStatus).toHaveBeenCalledWith({ factUnit: 4 });
    expect(res.factUnit).toBe(4);
    expect(res.locations).toEqual([
      { procLocSeq: 10, procLocName: '파워셀 조립', division: 'asm' },
      { procLocSeq: 20, procLocName: 'FE 제관', division: 'fab' },
    ]);
    expect(res.cards).toHaveLength(1);
    expect(res.cards[0]).toMatchObject({
      itemName: 'POWER CELL ASSY',
      lastWorkDate: '20260706',
      workStatusName: '미진행',
    });
    expect(res.cards[0].waitingDays).toBeGreaterThanOrEqual(0);
    expect(res.carryover?.fossilPlanCount).toBe(2);
  });

  it('활동 SELECT는 TTL 내 재호출 시 캐시 재사용 (factUnit별)', async () => {
    await service.findWaiting(4);
    await service.findWaiting(4);
    expect(findLastActivityByPlan).toHaveBeenCalledTimes(1);
    await service.findWaiting(2);
    expect(findLastActivityByPlan).toHaveBeenCalledTimes(2);
  });

  it('TTL(15s) 만료 후 재호출 시 활동 SELECT를 다시 실행한다', async () => {
    // 구현이 Date.now() 기반이므로 spyOn으로 시간 경과를 직접 시뮬레이트
    const base = Date.now();
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(base);

    await service.findWaiting(4);
    expect(findLastActivityByPlan).toHaveBeenCalledTimes(1);

    // 만료 직전(14,999ms) — 캐시 재사용
    nowSpy.mockReturnValue(base + 14_999);
    await service.findWaiting(4);
    expect(findLastActivityByPlan).toHaveBeenCalledTimes(1);

    // 만료 시점(15,000ms) — 재조회
    nowSpy.mockReturnValue(base + 15_000);
    await service.findWaiting(4);
    expect(findLastActivityByPlan).toHaveBeenCalledTimes(2);
  });

  it('활동 SELECT 실패 시 조회가 실패하고, 죽은 캐시 없이 다음 호출은 재시도한다', async () => {
    findLastActivityByPlan.mockRejectedValueOnce(new Error('DB down'));

    // (a) 실패가 조회 호출자에게 전파된다
    await expect(service.findWaiting(4)).rejects.toThrow('DB down');
    expect(findLastActivityByPlan).toHaveBeenCalledTimes(1);

    // (b) 실패 캐시는 삭제됨 — TTL 내 재호출이지만 죽은 캐시를 재사용하지 않고
    //     재시도하여 정상 응답한다 (기본 mock은 성공 응답)
    const res = await service.findWaiting(4);
    expect(findLastActivityByPlan).toHaveBeenCalledTimes(2);
    expect(res.cards[0].lastWorkDate).toBe('20260706');
  });
});

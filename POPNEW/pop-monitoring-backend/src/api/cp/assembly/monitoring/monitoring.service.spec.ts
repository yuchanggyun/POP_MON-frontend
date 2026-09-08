import { MonitoringService } from './monitoring.service';
import type { MonitoringRepository } from './monitoring.repository';
import type { MonitoringDailyQueryDto } from './dto/request/daily.query.dto';
import type { MonitoringProcessesQueryDto } from './dto/request/processes.query.dto';
import type { MonitoringRealtimeQueryDto } from './dto/request/realtime.query.dto';
import type { MonitoringUnitDetailQueryDto } from './dto/request/unit-detail.query.dto';
import type { MonitoringUnitListQueryDto } from './dto/request/unit-list.query.dto';
import type { MonitoringUnitResolveQueryDto } from './dto/request/unit-resolve.query.dto';
import type { PinoLogger } from 'nestjs-pino';

describe('MonitoringService', () => {
  let service: MonitoringService;
  let repository: jest.Mocked<MonitoringRepository>;
  let logger: jest.Mocked<PinoLogger>;
  let findRealtimeData: jest.Mock;
  let findDailyData: jest.Mock;
  let findProcesses: jest.Mock;
  let findWaitingProcesses: jest.Mock;
  let findUnitList: jest.Mock;
  let findUnitDetail: jest.Mock;
  let findUnitKey: jest.Mock;
  let warn: jest.Mock;

  beforeEach(() => {
    findRealtimeData = jest.fn();
    findDailyData = jest.fn();
    findProcesses = jest.fn();
    findWaitingProcesses = jest.fn();
    findUnitList = jest.fn();
    findUnitDetail = jest.fn();
    findUnitKey = jest.fn();
    warn = jest.fn();

    repository = {
      findRealtimeData,
      findDailyData,
      findProcesses,
      findWaitingProcesses,
      findUnitList,
      findUnitDetail,
      findUnitKey,
    } as unknown as jest.Mocked<MonitoringRepository>;

    logger = {
      setContext: jest.fn(),
      debug: jest.fn(),
      warn,
    } as unknown as jest.Mocked<PinoLogger>;

    service = new MonitoringService(repository, logger);
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  it('applies default factUnit for realtime and returns grouped result', async () => {
    findRealtimeData.mockResolvedValue([]);

    const result = await service.findRealtimeData(
      {} as MonitoringRealtimeQueryDto,
    );

    expect(findRealtimeData).toHaveBeenCalledWith({ factUnit: 2 });
    expect(result.driveUnitAssembly).toEqual([]);
  });

  it('applies default factUnit for daily query', async () => {
    findDailyData.mockResolvedValue([]);

    const query = { date: '2026-01-15' } as MonitoringDailyQueryDto;
    const result = await service.findDailyData(query);

    expect(findDailyData).toHaveBeenCalledWith({
      date: '2026-01-15',
      factUnit: 2,
    });
    expect(result.corePumpAssembly).toEqual([]);
  });

  it('transforms process status rows', async () => {
    findProcesses.mockResolvedValue([
      {
        Gubun: '1',
        CurrentLeadTimeDays: 5,
        WaitingDays: null,
        CHK: 1,
        ProdPlanSeq: 1001,
        ProdPlanNo: 'PLAN1001',
        TemplateSeq: 100,
        TemplatProcNo: '10',
        ProcTypeSeq: 50,
        ProcTypeName: 'DriveUnit',
        ToProcTypeSeq: 51,
        ToProcTypeName: 'NextProcess',
        CurProcCompleteDate: '',
        IsCurProcCompletedYn: 'N',
        IsWaitingYn: 'N',
        ModelSerialList: 'CP42RZ1 / 1038',
        StartDT: new Date(2026, 0, 8, 13, 0),
        EndDT: null,
        WorkerCount: 3,
        TotalWorkHour: 2.5,
      },
    ]);

    const result = await service.findProcesses(
      {} as MonitoringProcessesQueryDto,
    );

    expect(result.driveUnitAssembly).toHaveLength(1);
    expect(result.driveUnitAssembly[0]).toMatchObject({
      model: 'CP42RZ1',
      serialNo: '1038',
      status: 'in_progress',
    });
  });

  it('uses waiting status mapping for waiting processes', async () => {
    findWaitingProcesses.mockResolvedValue([
      {
        Gubun: '4',
        CurrentLeadTimeDays: 10,
        WaitingDays: null,
        CHK: 2,
        ProdPlanSeq: 1002,
        ProdPlanNo: 'PLAN1002',
        TemplateSeq: 101,
        TemplatProcNo: '11',
        ProcTypeSeq: 50,
        ProcTypeName: 'DriveUnit',
        ToProcTypeSeq: 51,
        ToProcTypeName: 'NextProcess',
        CurProcCompleteDate: '',
        IsCurProcCompletedYn: 'N',
        IsWaitingYn: 'N',
        ModelSerialList: 'CP42RZ1 / 1038',
        StartDT: new Date(2026, 0, 8, 13, 0),
        EndDT: null,
        WorkerCount: 3,
        TotalWorkHour: 2.5,
      },
    ]);

    const result = await service.findWaitingProcesses(
      {} as MonitoringProcessesQueryDto,
    );

    expect(result.driveUnitAssembly).toHaveLength(1);
    expect(result.driveUnitAssembly[0]).toMatchObject({
      status: 'completed',
    });
  });

  it('applies defaults for unit list query', async () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 0, 15, 12, 0));
    findUnitList.mockResolvedValue([]);

    await service.findUnitList({} as MonitoringUnitListQueryDto);

    expect(findUnitList).toHaveBeenCalledWith({
      factUnit: 2,
      prodPlanMonth: '202601',
      modelSeq: 0,
      serialNo: '',
    });
  });

  it('returns null when unit detail has no rows', async () => {
    findUnitDetail.mockResolvedValue([]);

    const result = await service.findUnitDetail({
      modelSeq: 1,
      prodPlanSeq: 2,
      serialNo: 'S1',
    } as MonitoringUnitDetailQueryDto);

    expect(findUnitDetail).toHaveBeenCalledWith({
      modelSeq: 1,
      prodPlanSeq: 2,
      serialNo: 'S1',
      factUnit: 2,
      specSeq: 0,
      workingEndDate: '',
    });
    expect(result).toBeNull();
  });

  it('warns when multiple tracks are returned', async () => {
    findUnitDetail.mockResolvedValue([
      {
        ProdPlanSeq: 1,
        ProdPlanNo: 'PLAN1',
        ModelSeq: 10,
        SerialNo: 'S001',
        ModelName: 'Model-A',
        RowBlock: 1,
        Proc1: null,
        Work1: null,
        Proc2: null,
        Work2: null,
        Proc3: null,
        Work3: null,
        Proc4: null,
        Work4: null,
        Proc5: null,
        Work5: null,
      },
      {
        ProdPlanSeq: 2,
        ProdPlanNo: 'PLAN2',
        ModelSeq: 11,
        SerialNo: 'S002',
        ModelName: 'Model-B',
        RowBlock: 1,
        Proc1: null,
        Work1: null,
        Proc2: null,
        Work2: null,
        Proc3: null,
        Work3: null,
        Proc4: null,
        Work4: null,
        Proc5: null,
        Work5: null,
      },
    ]);

    const result = await service.findUnitDetail({
      modelSeq: 10,
      prodPlanSeq: 1,
      serialNo: 'S001',
    } as MonitoringUnitDetailQueryDto);

    expect(warn).toHaveBeenCalled();
    expect(result?.prodPlanSeq).toBe(1);
  });

  it('findUnitKey applies default factUnit and passes the display key through', async () => {
    findUnitKey.mockResolvedValue({
      prodPlanSeq: 584271,
      prodPlanNo: 'CP202609100024',
      modelSeq: 20015204,
      modelName: 'LP15000HPN',
      serialNo: '0020',
      factUnit: 2,
    });

    const result = await service.findUnitKey({
      modelName: 'LP15000HPN',
      serialNo: '0020',
    } as MonitoringUnitResolveQueryDto);

    expect(findUnitKey).toHaveBeenCalledWith({
      modelName: 'LP15000HPN',
      serialNo: '0020',
      factUnit: 2,
    });
    expect(result?.prodPlanSeq).toBe(584271);
  });

  it('findUnitKey keeps an explicit factUnit (FE=3 / AT=4)', async () => {
    findUnitKey.mockResolvedValue(null);

    const result = await service.findUnitKey({
      factUnit: 3,
      modelName: 'EAP28',
      serialNo: '2025001',
    } as MonitoringUnitResolveQueryDto);

    expect(findUnitKey).toHaveBeenCalledWith({
      factUnit: 3,
      modelName: 'EAP28',
      serialNo: '2025001',
    });
    expect(result).toBeNull();
  });
});

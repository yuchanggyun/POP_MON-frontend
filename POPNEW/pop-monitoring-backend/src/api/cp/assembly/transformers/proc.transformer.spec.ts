import {
  findProcMapEntry,
  transformProcColumns,
  transformProcessStatus,
} from './proc.transformer';

describe('proc transformer', () => {
  it('findProcMapEntry matches keywords ignoring whitespace', () => {
    const entry = findProcMapEntry('Drive Unit');
    expect(entry?.processName).toBe('driveUnitAssembly');
  });

  it('transformProcColumns parses PROC rows and groups by process', () => {
    const rows = [
      {
        PROC_1:
          'LP690 / 0006\nDriveUnit\n시작시간: 2026-01-05 08:30\n작업인원: 2\n투입공수: 1.5\n작업자: A, B',
        PROC_2: '123',
        PROC_3: 'LP800 / 0008\nUnknownProc\n시작시간: 2026-01-05 09:00',
      },
    ];

    const result = transformProcColumns(rows);

    expect(result.driveUnitAssembly).toHaveLength(1);
    expect(result.driveUnitAssembly[0]).toEqual(
      expect.objectContaining({
        model: 'LP690',
        serialNo: '0006',
        processName: 'DriveUnit',
        startTime: '2026-01-05 08:30',
        workerCount: 2,
        inputHours: 1.5,
        workers: ['A', 'B'],
      }),
    );
  });

  it('transformProcessStatus parses structured rows with status mapping', () => {
    const rows = [
      {
        ProcTypeName: 'DriveUnit',
        ModelSerialList: 'CP42RZ1 / 1038',
        StartDT: new Date(2026, 0, 8, 13, 0),
        EndDT: new Date(2026, 0, 9, 9, 30),
        WorkerCount: 3,
        TotalWorkHour: 2.5,
        Gubun: '2',
        WaitingDays: 4,
      },
      {
        ProcTypeName: 'Unknown',
        ModelSerialList: 'X / 1',
        StartDT: new Date(2026, 0, 1, 0, 0),
        Gubun: '1',
      },
    ];

    const result = transformProcessStatus(rows);

    expect(result.driveUnitAssembly).toHaveLength(1);
    expect(result.driveUnitAssembly[0]).toEqual(
      expect.objectContaining({
        model: 'CP42RZ1',
        serialNo: '1038',
        processName: 'DriveUnit',
        startTime: '2026-01-08 13:00',
        workerCount: 3,
        inputHours: 2.5,
        status: 'waiting',
        endTime: '2026-01-09 09:30',
        waitingDays: 4,
      }),
    );
  });
});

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

  // 운영 실측(ERP-DB-MAIN/EVDM · 2026-09-08 · READ-ONLY): FactUnit=2 ProcTypeName 전수 15종.
  // 부분문자열 매칭이라 짧은 키워드('붐')가 긴 이름('붐탑재')을 선점하면 안 된다.
  it.each([
    ['CP_BP_드라이브유닛조립', 'driveUnitAssembly'],
    ['CP_BP_코어펌프조립', 'corePumpAssembly'],
    ['CP_BP_레그조립', 'legAssembly'],
    ['CP_BP_샤시개조', 'chassisModification'],
    ['CP_BP_메인조립', 'mainAssembly'],
    ['CP_BP_샤시탑재', 'chassisMount'],
    ['CP_BP_붐조립', 'boomAssembly'],
    ['CP_BP_붐탑재', 'boomMount'],
    ['CP_BP_시험', 'test'],
    ['CP_BP_액세서리', 'accessory'],
    ['CP_BP_완성검사', 'finalInspection'],
    ['CP_BP_확인검사', 'confirmInspection'],
    ['CP_BP_도장', 'painting'],
    ['CP_BP_비가동', 'idle'],
    ['CP_비가동', 'idle'],
  ])('findProcMapEntry maps %s to %s', (procTypeName, expected) => {
    expect(findProcMapEntry(procTypeName)?.processName).toBe(expected);
  });

  it('findProcMapEntry prefers the longest matching keyword', () => {
    // '붐탑재'는 '붐'(boomAssembly)도 포함하지만 더 구체적인 boomMount로 가야 한다
    expect(findProcMapEntry('BoomMount')?.processName).toBe('boomMount');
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

  // mssql(tedious)는 기본 useUTC:true라 DB의 DATETIME(타임존 없는 벽시계 값)을 UTC로 해석한 Date를 준다.
  // 로컬 게터로 읽으면 프로세스 TZ만큼 밀린다(운영 .193=KST → +9h).
  // 실측(ERP-DB-MAIN/EVDM · 2026-09-08 09:13 · READ-ONLY):
  //   CP56CXN/1159 메인조립 DB 20260908 08:37 → API가 '2026-09-08 17:37'로 표시
  it('transformProcessStatus keeps DB wall-clock time (no timezone shift)', () => {
    const rows = [
      {
        ProcTypeName: 'DriveUnit',
        ModelSerialList: 'CP56CXN / 1159',
        // tedious가 만드는 형태 그대로: DB 값 2026-09-08 08:37 을 UTC로 해석한 Date
        StartDT: new Date(Date.UTC(2026, 8, 8, 8, 37)),
        EndDT: new Date(Date.UTC(2026, 8, 8, 17, 50)),
        Gubun: '1',
      },
    ];

    const result = transformProcessStatus(rows);

    expect(result.driveUnitAssembly[0].startTime).toBe('2026-09-08 08:37');
    expect(result.driveUnitAssembly[0].endTime).toBe('2026-09-08 17:50');
  });

  it('transformProcessStatus parses structured rows with status mapping', () => {
    const rows = [
      {
        ProcTypeName: 'DriveUnit',
        ModelSerialList: 'CP42RZ1 / 1038',
        // tedious(useUTC:true)가 DB DATETIME으로 만드는 형태
        StartDT: new Date(Date.UTC(2026, 0, 8, 13, 0)),
        EndDT: new Date(Date.UTC(2026, 0, 9, 9, 30)),
        WorkerCount: 3,
        TotalWorkHour: 2.5,
        Gubun: '2',
        WaitingDays: 4,
      },
      {
        ProcTypeName: 'Unknown',
        ModelSerialList: 'X / 1',
        StartDT: new Date(Date.UTC(2026, 0, 1, 0, 0)),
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

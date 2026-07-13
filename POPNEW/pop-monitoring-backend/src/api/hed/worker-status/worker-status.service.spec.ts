import { HedWorkerStatusService } from './worker-status.service';
import { HedWorkerStatusRepository, ROW_LIMIT, WorkerRowRaw } from './worker-status.repository';

const mkRow = (i: number): WorkerRowRaw => ({
  workingDate: '20260601',
  empSeq: i,
  empName: `작업자${i}`,
  serialNo: '2026002',
  procTypeName: 'FE_조립',
  procName: 'FE_기본 조립',
  hourFr: '08:00',
  hourTo: '17:00',
  totalHour: '08:00',
  workStatus: 2000278004,
  workStatusName: '작업완료',
});

const stubRepo = (rowCount: number): HedWorkerStatusRepository =>
  ({
    fetchWorkerStatus: jest.fn().mockResolvedValue({
      summary: { totalWorkers: 3, activeWorkers: 2, totalMinutes: 600, workMinutes: 480 },
      rows: Array.from({ length: rowCount }, (_, i) => mkRow(i)),
      byProcType: [{ procTypeName: 'FE_조립', workMinutes: 480 }],
    }),
  }) as unknown as HedWorkerStatusRepository;

describe('HedWorkerStatusService', () => {
  it('bu→FactUnit·Mh 변환·행 파생값', async () => {
    const svc = new HedWorkerStatusService(stubRepo(2));
    const d = await svc.getWorkerStatus('fe', '20260601', '20260607');
    expect(d.factUnit).toBe(3);
    expect(d.summary.totalHours).toBe(10);
    expect(d.summary.workHours).toBe(8);
    expect(d.rows[0].totalHourDec).toBe(8);
    expect(d.byProcType[0].hours).toBe(8);
    expect(d.truncated).toBe(false);
    expect(d.rowCount).toBe(2);
  });

  it('빈 이름 폴백: empName → (미등록)', async () => {
    const repo = stubRepo(1);
    (repo.fetchWorkerStatus as jest.Mock).mockResolvedValue({
      summary: { totalWorkers: 1, activeWorkers: 1, totalMinutes: 60, workMinutes: 60 },
      rows: [{ ...mkRow(1), empName: '', workStatusName: '', workStatus: 0 }],
      byProcType: [],
    });
    const d = await new HedWorkerStatusService(repo).getWorkerStatus('at', '20260601', '20260607');
    expect(d.factUnit).toBe(4);
    expect(d.rows[0].empName).toBe('(미등록)');
    expect(d.rows[0].workStatusName).toBe('미지정');
  });

  it('ROW_LIMIT 초과: truncated=true·5000행 컷', async () => {
    const svc = new HedWorkerStatusService(stubRepo(ROW_LIMIT + 1));
    const d = await svc.getWorkerStatus('cp', '20260601', '20260607');
    expect(d.factUnit).toBe(2);
    expect(d.truncated).toBe(true);
    expect(d.rowCount).toBe(ROW_LIMIT);
    expect(d.rows.length).toBe(ROW_LIMIT);
  });
});

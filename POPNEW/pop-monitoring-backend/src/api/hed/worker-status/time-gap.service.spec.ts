import { HedTimeGapService } from './time-gap.service';
import { HedTimeGapRepository } from './time-gap.repository';

const stubRepo = (data: {
  roster: { empSeq: number; empName: string; deptSeq: number; deptName: string }[];
  actual: { empSeq: number; minutes: number }[];
  active: { empSeq: number }[];
}): HedTimeGapRepository =>
  ({ fetchTimeGap: jest.fn().mockResolvedValue(data) }) as unknown as HedTimeGapRepository;

const emp = (empSeq: number, empName: string) => ({ empSeq, empName, deptSeq: 20, deptName: 'FE생산팀' });

describe('HedTimeGapService', () => {
  it('bu→FactUnit·상태분류·요약 집계 (활성자만 누락 집계)', async () => {
    const repo = stubRepo({
      roster: [emp(1, '가'), emp(2, '나'), emp(3, '다'), emp(4, '라')],
      actual: [
        { empSeq: 1, minutes: 510 }, // 정상
        { empSeq: 2, minutes: 360 }, // 미달 150
        { empSeq: 4, minutes: 630 }, // 초과
      ],
      active: [{ empSeq: 1 }, { empSeq: 2 }, { empSeq: 3 }], // 4번은 dormant
    });
    const d = await new HedTimeGapService(repo).getTimeGap('fe', '20260714');

    expect(d.factUnit).toBe(3);
    expect(d.stdMinutes).toBe(510);
    expect(d.summary.rosterCount).toBe(4);
    expect(d.summary.activeCount).toBe(3);
    expect(d.summary.dormantCount).toBe(1);
    expect(d.summary.registeredCount).toBe(3);
    expect(d.summary.missingCount).toBe(1); // 3번(활성인데 실적 없음)
    expect(d.summary.shortCount).toBe(1); // 2번
    expect(d.summary.gapHours).toBe(11); // (510 + 150) / 60 = 11.0
    expect(d.flags).toEqual({ nonWorkingDay: false, lowActivity: false });
  });

  it('dormant(비활성)는 누락 집계에서 제외되나 행에는 포함', async () => {
    const repo = stubRepo({
      roster: [emp(1, '가'), emp(9, '장기미사용')],
      actual: [{ empSeq: 1, minutes: 510 }],
      active: [{ empSeq: 1 }],
    });
    const d = await new HedTimeGapService(repo).getTimeGap('cp', '20260714');

    expect(d.factUnit).toBe(2);
    expect(d.summary.missingCount).toBe(0); // 9번은 dormant라 미집계
    expect(d.summary.gapHours).toBe(0);
    expect(d.rows).toHaveLength(2);
    const dormantRow = d.rows.find((r) => r.empSeq === 9)!;
    expect(dormantRow.active).toBe(false);
    expect(dormantRow.status).toBe('missing');
    expect(dormantRow.minutes).toBeNull();
    expect(dormantRow.minutesText).toBe('-');
  });

  it('정렬: 활성 우선 → 부족분 DESC → 이름', async () => {
    const repo = stubRepo({
      roster: [emp(1, '정상'), emp(2, '미달'), emp(3, '미등록'), emp(9, '휴면')],
      actual: [{ empSeq: 1, minutes: 510 }, { empSeq: 2, minutes: 360 }],
      active: [{ empSeq: 1 }, { empSeq: 2 }, { empSeq: 3 }],
    });
    const d = await new HedTimeGapService(repo).getTimeGap('at', '20260714');

    expect(d.factUnit).toBe(4);
    expect(d.rows.map((r) => r.empName)).toEqual(['미등록', '미달', '정상', '휴면']);
    expect(d.rows[0].gapMinutes).toBe(510);
    expect(d.rows[1].gapMinutes).toBe(150);
  });

  it('비근무일(등록 0): flags.nonWorkingDay=true, rows 비움', async () => {
    const repo = stubRepo({
      roster: [emp(1, '가'), emp(2, '나')],
      actual: [],
      active: [{ empSeq: 1 }],
    });
    const d = await new HedTimeGapService(repo).getTimeGap('fe', '20260712');

    expect(d.flags.nonWorkingDay).toBe(true);
    expect(d.rows).toEqual([]);
    expect(d.summary.missingCount).toBe(0);
    expect(d.summary.gapHours).toBe(0);
    expect(d.summary.rosterCount).toBe(2); // 로스터 수치는 유지
  });

  it('저조(등록<40%): lowActivity=true지만 판정·목록은 유지', async () => {
    const repo = stubRepo({
      roster: [emp(1, '가'), emp(2, '나'), emp(3, '다'), emp(4, '라'), emp(5, '마')],
      actual: [{ empSeq: 1, minutes: 510 }],
      active: [{ empSeq: 1 }, { empSeq: 2 }],
    });
    const d = await new HedTimeGapService(repo).getTimeGap('fe', '20260711');

    expect(d.flags).toEqual({ nonWorkingDay: false, lowActivity: true });
    expect(d.rows).toHaveLength(5); // 은폐 없음
    expect(d.summary.missingCount).toBe(1); // 2번(활성·실적없음)
  });

  it('activeCount는 로스터 기준 — 로스터 밖 활성자(퇴사자 등)를 세지 않음', async () => {
    const repo = stubRepo({
      roster: [emp(1, '가'), emp(2, '나')],
      actual: [{ empSeq: 1, minutes: 510 }],
      // 99번: 최근 30일 실적은 있으나 조회일 로스터엔 없음(퇴사 등)
      active: [{ empSeq: 1 }, { empSeq: 99 }],
    });
    const d = await new HedTimeGapService(repo).getTimeGap('fe', '20260714');

    expect(d.summary.activeCount).toBe(1); // 로스터 내 활성자만
    expect(d.summary.activeCount + d.summary.dormantCount).toBe(d.summary.rosterCount);
    expect(d.rows.find((r) => r.empSeq === 99)).toBeUndefined(); // 로스터 밖은 행에도 없음
  });
});

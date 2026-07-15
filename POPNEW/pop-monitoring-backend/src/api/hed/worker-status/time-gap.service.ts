import { Injectable } from '@nestjs/common';
import { HedTimeGapRepository } from './time-gap.repository';
import {
  classify,
  computeFlags,
  gapOf,
  minutesToText,
  GapStatus,
  STD_MINUTES,
} from './time-gap.mapper';
import { BuKey } from './worker-status.service';

const FACT_UNIT: Record<BuKey, number> = { fe: 3, cp: 2, at: 4 };

export interface TimeGapRow {
  empSeq: number;
  empName: string;
  deptSeq: number;
  deptName: string;
  minutes: number | null;
  minutesText: string;
  gapMinutes: number;
  status: GapStatus;
  active: boolean;
}
export interface TimeGapData {
  bu: BuKey;
  factUnit: number;
  date: string;
  stdMinutes: number;
  summary: {
    rosterCount: number;
    activeCount: number;
    dormantCount: number;
    missingCount: number;
    shortCount: number;
    gapHours: number;
    registeredCount: number;
  };
  flags: { nonWorkingDay: boolean; lowActivity: boolean };
  rows: TimeGapRow[];
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

@Injectable()
export class HedTimeGapService {
  constructor(private readonly repo: HedTimeGapRepository) {}

  async getTimeGap(bu: BuKey, date: string): Promise<TimeGapData> {
    const factUnit = FACT_UNIT[bu];
    const raw = await this.repo.fetchTimeGap(factUnit, date);

    const minutesOf = new Map(raw.actual.map((a) => [a.empSeq, a.minutes]));
    const activeSet = new Set(raw.active.map((a) => a.empSeq));

    const rows: TimeGapRow[] = raw.roster.map((r) => {
      const minutes = minutesOf.has(r.empSeq) ? minutesOf.get(r.empSeq)! : null;
      return {
        empSeq: r.empSeq,
        empName: r.empName || '(미등록)',
        deptSeq: r.deptSeq,
        deptName: r.deptName,
        minutes,
        minutesText: minutesToText(minutes),
        gapMinutes: gapOf(minutes),
        status: classify(minutes),
        active: activeSet.has(r.empSeq),
      };
    });

    // 활성 우선 → 부족분 DESC → 이름
    rows.sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        b.gapMinutes - a.gapMinutes ||
        a.empName.localeCompare(b.empName, 'ko'),
    );

    const registeredCount = raw.actual.length;
    const flags = computeFlags(registeredCount, raw.roster.length);

    // 누락 집계는 활성자만 (dormant = POP 비대상 추정 — 설계 결정 #5)
    const activeRows = rows.filter((r) => r.active);
    const missingCount = flags.nonWorkingDay
      ? 0
      : activeRows.filter((r) => r.status === 'missing').length;
    const shortCount = flags.nonWorkingDay
      ? 0
      : activeRows.filter((r) => r.status === 'short').length;
    const gapMinutes = flags.nonWorkingDay
      ? 0
      : activeRows.reduce((sum, r) => sum + r.gapMinutes, 0);

    return {
      bu,
      factUnit,
      date,
      stdMinutes: STD_MINUTES,
      summary: {
        rosterCount: raw.roster.length,
        activeCount: rows.filter((r) => r.active).length,
        dormantCount: rows.filter((r) => !r.active).length,
        missingCount,
        shortCount,
        gapHours: round1(gapMinutes / 60),
        registeredCount,
      },
      flags,
      // 비근무일이면 판정 보류 — 목록 비움 (설계 §5)
      rows: flags.nonWorkingDay ? [] : rows,
    };
  }
}

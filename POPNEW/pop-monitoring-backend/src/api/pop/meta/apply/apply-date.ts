/**
 * evdm_SPDPOPProcPlanAllSave의 날짜 산식(TS 포팅) — DB·Nest 의존 0 순수 함수.
 *
 * SP 원문 로직(실측 검증 45/45 PASS — docs/pop-meta-improve/probe-apply-basedate.md):
 *  1) New_SrtDate = DATEADD(DAY, WorkStrDay-1, @ProdDate), New_EndDate 동일(WorkEndDay)
 *  2) 주말밀기 커서(CUR2): MIN(New_SrtDate)~MAX(New_EndDate) 달력을 순회하며
 *     - 첫 날짜: CHK = Org (첫날이 주말이어도 그대로 — SP와 동일)
 *     - 금요일(CHK 기준, DATEFIRST 7의 DW=6)을 아직 못 만났으면 CHK = Org
 *     - k번째 금요일 통과 후 CHK = Org + 2k (@Cur3 = @Cur4*2; @Cur4++)
 *  3) SrtDate = CHK(New_SrtDate), EndDate = CHK(New_EndDate)
 *
 * 기준일 역산(@ProdDate는 화면 입력이라 미영속): CHK(첫 날짜)=첫 날짜 + 매핑 단조증가이므로
 *   base = MIN(SrtDate) − (MIN(WorkStrDay) − 1)일
 */

const D8_RE = /^\d{8}$/;

function toUtc(d8: string): Date {
  if (!D8_RE.test(d8)) {
    throw new Error(`yyyyMMdd 형식이 아닙니다: ${d8}`);
  }
  return new Date(Date.UTC(Number(d8.slice(0, 4)), Number(d8.slice(4, 6)) - 1, Number(d8.slice(6, 8))));
}

function toD8(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${dd}`;
}

/** d8 + n일 (n 음수 허용). */
export function addDays(d8: string, days: number): string {
  const d = toUtc(d8);
  d.setUTCDate(d.getUTCDate() + days);
  return toD8(d);
}

/**
 * SP CUR2 커서 이식: [minD8..maxD8] 달력일 → 주말밀기 적용일 매핑.
 * getUTCDay()===5 = 금요일 (SQL DATEFIRST 7의 DATEPART(DW)=6과 동일).
 */
export function buildWeekendShiftMap(minD8: string, maxD8: string): Map<string, string> {
  const map = new Map<string, string>();
  const min = toUtc(minD8);
  const max = toUtc(maxD8);
  if (min.getTime() > max.getTime()) {
    throw new Error(`달력 범위 역전: ${minD8} > ${maxD8}`);
  }
  let fridays = 0; // @Cur2
  let shift = 2; // @Cur3
  let unit = 1; // @Cur4
  for (let t = min.getTime(); t <= max.getTime(); t += 86400000) {
    const org = new Date(t);
    let chk: Date;
    if (t === min.getTime() || fridays < 1) {
      chk = org;
    } else {
      chk = new Date(t + shift * 86400000);
    }
    map.set(toD8(org), toD8(chk));
    if (chk.getUTCDay() === 5) {
      fridays += 1;
      shift = unit * 2;
      unit += 1;
    }
  }
  return map;
}

/** 기준일 역산: MIN(SrtDate) − (MIN(WorkStrDay)−1)일. 입력이 비면 예외. */
export function deriveBaseDate(rows: readonly { srtDate: string; workStrDay: number }[]): string {
  if (rows.length === 0) {
    throw new Error('deriveBaseDate: 기준일을 도출할 스텝이 없습니다');
  }
  let minSrt: string | null = null;
  let minWsd = Number.POSITIVE_INFINITY;
  for (const r of rows) {
    if (!Number.isInteger(r.workStrDay) || r.workStrDay < 1) {
      throw new Error(`deriveBaseDate: WorkStrDay가 양의 정수가 아닙니다: ${r.workStrDay}`);
    }
    if (minSrt === null || r.srtDate < minSrt) minSrt = r.srtDate;
    if (r.workStrDay < minWsd) minWsd = r.workStrDay;
  }
  return addDays(minSrt as string, -(minWsd - 1));
}

/**
 * 새 템플릿 스텝 오프셋(WorkStrDay/WorkEndDay) → 주말밀기 적용된 SrtDate/EndDate.
 * 입력 순서 그대로 반환한다(정렬 없음 — 호출부가 순서 결정).
 */
export function shiftDates(
  base: string,
  steps: readonly { strDay: number; endDay: number }[],
): { srtDate: string; endDate: string }[] {
  if (steps.length === 0) return [];
  for (const s of steps) {
    if (!Number.isInteger(s.strDay) || s.strDay < 1 || !Number.isInteger(s.endDay) || s.endDay < 1) {
      throw new Error(`shiftDates: 일차 오프셋이 양의 정수가 아닙니다: ${s.strDay}/${s.endDay}`);
    }
  }
  const minDay = Math.min(...steps.map((s) => s.strDay));
  const maxDay = Math.max(...steps.map((s) => Math.max(s.strDay, s.endDay)));
  const map = buildWeekendShiftMap(addDays(base, minDay - 1), addDays(base, maxDay - 1));
  return steps.map((s) => {
    const srt = map.get(addDays(base, s.strDay - 1));
    const end = map.get(addDays(base, s.endDay - 1));
    if (!srt || !end) {
      throw new Error(`shiftDates: 달력 매핑 누락 (strDay=${s.strDay}, endDay=${s.endDay})`);
    }
    return { srtDate: srt, endDate: end };
  });
}

import type {
  AtPlanRowResponseDto,
  AtProcRowResponseDto,
} from '../../at/assembly/monitoring/dto/response';

/** 대기 판정 상태 (AT 2026-07-06 실측 근거 — 잔여 수량 대기인 부분진행 포함) */
export const WAITING_STATUSES: readonly string[] = ['미진행', '부분진행'];

/** 공용 대기 카드 — 스펙 §2.3 (프론트 zod 스키마와 필드 1:1) */
export type WaitingCardDto = {
  prodPlanSeq: number;
  prodPlanNo: string;
  modelName: string;
  serialNo: string;
  itemName: string;
  procLocSeq: number;
  procSeq: number | null;
  procName: string;
  workStatusName: string;
  procError: boolean;
  plannedQty: number;
  completedQty: number;
  lastWorkDate: string | null;
  lastWorkProcName: string | null;
  startDate: string | null;
  waitingDays: number | null;
};

const YMD = /^\d{8}$/;

const parseYmd = (value: string): Date | null => {
  if (!YMD.test(value)) return null;
  return new Date(
    Number(value.slice(0, 4)),
    Number(value.slice(4, 6)) - 1,
    Number(value.slice(6, 8)),
  );
};

/** 자정 기준 일수 차 (음수 0 클램프, 형식 불일치 null) */
export const daysBetweenYmd = (
  fromYmd: string,
  todayYmd: string,
): number | null => {
  const from = parseYmd(fromYmd);
  const today = parseYmd(todayYmd);
  if (!from || !today) return null;
  return Math.max(0, Math.round((today.getTime() - from.getTime()) / 86_400_000));
};

/** 공정행의 활동일 (시작/종료 중 큰 값 — 형식 불일치는 무시) */
const procActivityYmd = (proc: AtProcRowResponseDto): string | null => {
  const st = proc.workingStDate && YMD.test(proc.workingStDate) ? proc.workingStDate : null;
  const end = proc.workingEndDate && YMD.test(proc.workingEndDate) ? proc.workingEndDate : null;
  if (st && end) return end > st ? end : st;
  return end ?? st;
};

/**
 * proc-status의 procs/plans → 대기 카드 목록.
 * - 대기 = WAITING_STATUSES. 그 외(작업중/완료 등) 제외.
 * - itemName = plans에서 (prodPlanSeq, procLocSeq) 조인 (미매칭 빈문자 보존).
 * - lastWorkDate = 활동맵(전체 DailyWork 집계) 우선, 없으면 공정행 파생.
 * - lastWorkProcName = 플랜 공정행 중 활동일 최댓값 행의 공정명 (조회 범위 내).
 * - waitingDays = 금일 − (lastWorkDate ?? 계획시작일). 기준일 없으면 null.
 * - 정렬 = waitingDays 내림차순(null 마지막), 동률 prodPlanNo 오름차순.
 */
export function buildWaitingCards(
  procs: AtProcRowResponseDto[],
  plans: AtPlanRowResponseDto[],
  activityByPlan: ReadonlyMap<number, string>,
  todayYmd: string,
): WaitingCardDto[] {
  const planByKey = new Map(
    plans.map((p) => [`${p.prodPlanSeq}:${p.procLocSeq}`, p]),
  );

  // 플랜별 최종 작업 공정 (공정행 파생 — 활동일 최댓값 행)
  const lastWorkByPlan = new Map<number, { ymd: string; procName: string }>();
  for (const proc of procs) {
    const ymd = procActivityYmd(proc);
    if (!ymd) continue;
    const prev = lastWorkByPlan.get(proc.prodPlanSeq);
    if (!prev || ymd > prev.ymd) {
      lastWorkByPlan.set(proc.prodPlanSeq, { ymd, procName: proc.procName });
    }
  }

  const cards = procs
    .filter((proc) => WAITING_STATUSES.includes(proc.workStatusName))
    .map((proc): WaitingCardDto => {
      const plan = planByKey.get(`${proc.prodPlanSeq}:${proc.procLocSeq}`);
      const derived = lastWorkByPlan.get(proc.prodPlanSeq) ?? null;
      const lastWorkDate =
        activityByPlan.get(proc.prodPlanSeq) ?? derived?.ymd ?? null;
      const refYmd = lastWorkDate ?? proc.startDate;
      return {
        prodPlanSeq: proc.prodPlanSeq,
        prodPlanNo: proc.prodPlanNo,
        modelName: proc.modelName,
        serialNo: proc.serialNo,
        itemName: plan?.itemName ?? '',
        procLocSeq: proc.procLocSeq,
        procSeq: proc.procSeq,
        procName: proc.procName,
        workStatusName: proc.workStatusName,
        procError: proc.procError,
        plannedQty: proc.plannedQty,
        completedQty: proc.completedQty,
        lastWorkDate,
        lastWorkProcName: derived?.procName ?? null,
        startDate: proc.startDate,
        waitingDays: refYmd ? daysBetweenYmd(refYmd, todayYmd) : null,
      };
    });

  return cards.sort((a, b) => {
    if (a.waitingDays == null && b.waitingDays == null)
      return a.prodPlanNo.localeCompare(b.prodPlanNo);
    if (a.waitingDays == null) return 1;
    if (b.waitingDays == null) return -1;
    if (b.waitingDays !== a.waitingDays) return b.waitingDays - a.waitingDays;
    return a.prodPlanNo.localeCompare(b.prodPlanNo);
  });
}

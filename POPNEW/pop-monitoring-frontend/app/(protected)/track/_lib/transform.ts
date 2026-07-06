// app/(protected)/track/_lib/transform.ts
import type {
  ApiUnit,
  ApiUnitDetail,
  ApiStep,
  LotSummary,
  LotDetail,
  ProcessNode,
  LotStatus,
  ProcessStatus,
} from "../_components/types";

/**
 * API step status를 UI ProcessStatus로 변환
 */
function mapStepStatusToProcessStatus(
  status: ApiStep["status"]
): ProcessStatus {
  const mapping: Record<ApiStep["status"], ProcessStatus> = {
    COMPLETED: "DONE",
    IN_PROGRESS: "IN_PROGRESS",
    NOT_STARTED: "NOT_STARTED",
  };
  return mapping[status];
}

/**
 * 완료된 step 수를 기준으로 진행률 계산
 */
function calculateProgressPct(steps: ApiStep[]): number {
  if (steps.length === 0) return 0;
  const completedCount = steps.filter((s) => s.status === "COMPLETED").length;
  return Math.round((completedCount / steps.length) * 100);
}

/**
 * 작업 상태 판단 (진행중인 step이 있으면 IN_PROGRESS, 모두 완료면 DONE, 아니면 PENDING)
 */
function determineLotStatus(steps: ApiStep[]): LotStatus {
  if (steps.length === 0) return "PENDING";

  const hasInProgress = steps.some((s) => s.status === "IN_PROGRESS");
  if (hasInProgress) return "IN_PROGRESS";

  const allCompleted = steps.every((s) => s.status === "COMPLETED");
  if (allCompleted) return "DONE";

  return "PENDING";
}

/**
 * 현재 시간을 HH:mm:ss 형식으로 반환
 */
function getCurrentTimeText(): string {
  const now = new Date();
  return now.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

/**
 * ApiUnit을 LotSummary로 변환
 * 주의: API에서 진행률이나 상태 정보가 없으므로, detail API를 호출해야 정확한 값을 알 수 있음
 * 여기서는 임시로 IN_PROGRESS 상태로 설정
 */
export function transformUnitToSummary(unit: ApiUnit): LotSummary {
  return {
    lotId: `${unit.prodPlanSeq}-${unit.modelSeq}-${unit.serialNo}`,
    lotCode: unit.prodPlanNo,
    machineCode: unit.modelName,
    sequence: parseInt(unit.serialNo, 10) || 0,
    status: "IN_PROGRESS", // 기본값 (detail에서 정확한 상태 확인 필요)
    progressPct: 0, // 기본값 (detail에서 정확한 진행률 확인 필요)
    updatedAtText: getCurrentTimeText(),
  };
}

/**
 * ApiUnitDetail을 LotDetail로 변환
 */
export function transformUnitDetailToLotDetail(
  detail: ApiUnitDetail
): LotDetail {
  const lotId = `${detail.prodPlanSeq}-${detail.modelSeq}-${detail.serialNo}`;

  const processes: ProcessNode[] = detail.steps.map((step, index) => ({
    id: `${lotId}-step-${index}`,
    name: step.name,
    status: mapStepStatusToProcessStatus(step.status),
    durationText:
      step.status === "COMPLETED" && step.durationMinutes === null
        ? undefined
        : step.durationText || undefined,
    finishedAtText: step.completedAt
      ? step.completedAt.replace(/-/g, "")
      : undefined,
  }));

  const progressPct = calculateProgressPct(detail.steps);

  // 시작일/종료일은 API에서 제공하지 않으므로 임시로 현재 날짜 사용
  const today = new Date();
  const startDate = today.toISOString().split("T")[0];
  const endDate = new Date(today.getTime() + 14 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split("T")[0];

  return {
    lotId,
    machineCode: detail.modelName,
    sequence: parseInt(detail.serialNo, 10) || 0,
    progressPct,
    startDate,
    endDate,
    processes,
  };
}

/**
 * ApiUnitDetail의 steps를 기반으로 LotSummary의 상태와 진행률 업데이트
 */
export function enrichSummaryWithDetail(
  summary: LotSummary,
  detail: ApiUnitDetail
): LotSummary {
  const status = determineLotStatus(detail.steps);
  const progressPct = calculateProgressPct(detail.steps);

  return {
    ...summary,
    status,
    progressPct,
  };
}

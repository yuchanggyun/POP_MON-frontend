// app/(protected)/track/_components/types.ts

// ============ API 응답 타입 ============
export type ApiUnitResponse = {
  success: boolean;
  data: ApiUnit[];
};

export type ApiUnit = {
  prodPlanSeq: number;
  prodPlanNo: string;
  modelSeq: number;
  modelName: string;
  serialNo: string;
  factUnit: number;
  prodPlanMonth: string;
  recentWorkingDate: string;
  specSeq: number;
};

export type ApiUnitDetailResponse = {
  success: boolean;
  data: ApiUnitDetail;
};

export type ApiUnitDetail = {
  prodPlanSeq: number;
  prodPlanNo: string;
  modelSeq: number;
  serialNo: string;
  modelName: string;
  steps: ApiStep[];
};

export type ApiStep = {
  name: string;
  status: "COMPLETED" | "IN_PROGRESS" | "NOT_STARTED";
  completedAt: string | null;
  durationMinutes: number | null;
  durationText: string;
  rawWork: string;
};

// ============ UI 타입 ============
export type LotStatus = "IN_PROGRESS" | "PENDING" | "DONE";

export type LotSummary = {
  lotId: string;
  lotCode: string; // 예: CP202512080085
  machineCode: string; // 예: CP42RZ1
  sequence: number; // 예: 1037
  status: LotStatus;
  progressPct: number; // 0~100
  updatedAtText: string; // 예: 16:48:06
};

export type ProcessStatus = "DONE" | "IN_PROGRESS" | "NOT_STARTED";

export type ProcessNode = {
  id: string;
  name: string; // 예: CP_BP_드라이브유닛조립
  status: ProcessStatus;
  durationText?: string; // 예: "33시간 37분"
  finishedAtText?: string; // 예: "20251203"
};

export type LotDetail = {
  lotId: string;
  machineCode: string;
  sequence: number;
  progressPct: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  processes: ProcessNode[];
};

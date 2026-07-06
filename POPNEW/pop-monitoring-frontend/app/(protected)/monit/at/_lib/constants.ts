// app/(protected)/monit/at/_lib/constants.ts

export const FACT_UNIT = 4;
export const REFRESH_MS = 10_000;
/** 기준공수: 작업인원 × 8.5h (08:30~12:00 + 13:00~18:00) */
export const STANDARD_WORK_HOURS = 8.5;

export type AtLocationDef = {
  procLocSeq: number;
  name: string;
  accent: string;
  tint: string;
};

/**
 * AT 브레이커 라인 고정 4구역 (2026-07-06 EVDM_SPDCodeHelpPOPWorkLocation 실측):
 * 38=AT_BREAKER_사상장, 39=AT_BREAKER_세척장, 36=AT_BREAKER_파워셀조립,
 * 37=AT_BREAKER_BRACKET_조립. 표시명은 AT_BREAKER_ 접두 제거.
 * accent/tint는 monit/cp monitoringLayout 팔레트에서 4색 선택.
 */
export const LOCATION_SECTIONS: AtLocationDef[] = [
  { procLocSeq: 38, name: "사상장", accent: "#D97706", tint: "#FEF3C7" },
  { procLocSeq: 39, name: "세척장", accent: "#2B6CB0", tint: "#E7F0FA" },
  { procLocSeq: 36, name: "파워셀조립", accent: "#2F855A", tint: "#E6F4EA" },
  { procLocSeq: 37, name: "브라켓 조립", accent: "#805AD5", tint: "#EEE9FA" },
];

/** 수량/위치 매칭 실패 카드 수용 섹션 (데이터 유실 방지) */
export const UNMATCHED_NAME = "미분류";
export const UNMATCHED_ACCENT = "#6B7280";
export const UNMATCHED_TINT = "#F3F4F6";

/** 진행상태 뱃지 팔레트 (WorkStatusName → 클래스) */
export const STATUS_BADGE_CLASSES: Record<string, string> = {
  작업중: "bg-emerald-50 border-emerald-200 text-emerald-700",
  부분진행: "bg-blue-50 border-blue-200 text-blue-700",
  전체완료: "bg-teal-50 border-teal-200 text-teal-700",
  완료: "bg-teal-50 border-teal-200 text-teal-700",
  자동종료: "bg-slate-100 border-slate-200 text-slate-600",
  중단: "bg-red-50 border-red-200 text-red-700",
  공정이상: "bg-red-50 border-red-200 text-red-700",
  미진행: "bg-amber-50 border-amber-200 text-amber-700",
};

export const STATUS_BADGE_FALLBACK =
  "bg-slate-100 border-slate-200 text-slate-600";

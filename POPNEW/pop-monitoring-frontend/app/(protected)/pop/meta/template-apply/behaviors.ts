// app/(protected)/pop/meta/template-apply/behaviors.ts
// 재적용(Task 6 API) 프론트 로컬 타입 미러 + kind 배지/행 스타일 + 날짜 포맷 유틸.
// apply.dto.ts(백엔드 전용 패키지) 실측 필드를 그대로 미러한다 — 추측 금지, template-studio/behaviors.ts와 동형 관용구.

/** apply.dto.ts ApplyTargetEntry 미러 — targets 응답 행. */
export interface ApplyTargetEntry {
  popProcSeq: number;
  prodPlanSeq: number;
  templateSeq: number;
  templateName: string;
  rootSeq: number;
  version: number;
  latestTemplateSeq: number;
  latestVersion: number;
  steps: number;
  startedSteps: number;
  unstartedSteps: number;
  minSrtDate: string;
  maxEndDate: string;
}

export type ApplyStepKind = "keep" | "replace" | "add" | "drop";

/** apply.dto.ts ApplyStepDiff 미러. */
export interface ApplyStepDiff {
  kind: ApplyStepKind;
  procTypeSeq: number;
  procSeq: number;
  templatProcNo: string;
  procName?: string;
  oldSrtDate?: string;
  newSrtDate?: string;
  popProcSerl?: number;
}

/** apply.dto.ts ApplyPreview 미러. */
export interface ApplyPreview {
  baseDate: string;
  fromTemplateSeq: number;
  toTemplateSeq: number;
  kept: number;
  replaced: number;
  added: number;
  dropped: number;
  steps: ApplyStepDiff[];
}

/** apply.dto.ts ApplyResult 미러(= ApplyPreview + applySeq). */
export interface ApplyResult extends ApplyPreview {
  applySeq: number;
}

/** preview 쿼리·execute body 공통 키(브리프 §3건). */
export interface ApplyKeysRequest {
  prodPlanSeq: number;
  popProcSeq: number;
  toTemplateSeq: number;
}

/** kind 배지: keep=회색·replace=파랑·add=초록·drop=취소선(brief §UI요구사항 고정 매핑). */
export const KIND_BADGE: Record<ApplyStepKind, { label: string; cls: string }> = {
  keep: { label: "유지", cls: "bg-gray-100 text-gray-600 border-gray-300" },
  replace: { label: "교체", cls: "bg-blue-50 text-blue-700 border-blue-300" },
  add: { label: "추가", cls: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  drop: { label: "삭제", cls: "bg-red-50 text-red-600 border-red-300" },
};

export function kindBadge(kind: ApplyStepKind): { label: string; cls: string } {
  return KIND_BADGE[kind];
}

/** drop 행은 취소선 텍스트로 표시(brief §UI요구사항). */
export function kindTextCls(kind: ApplyStepKind): string {
  return kind === "drop" ? "text-gray-400 line-through" : "text-gray-700";
}

/** nchar(16) 'YYYYMMDD'(RTRIM 후) → 'YYYY-MM-DD' 표기 — proc-flow-manage/_lib/api.ts formatYmd 동형 로컬 사본. */
export function formatYmd(v: string | null | undefined): string {
  const s = (v ?? "").trim();
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return s === "" ? "-" : s;
}

/** 대상 테이블 "구→신" 버전 표기. */
export function versionTransition(t: ApplyTargetEntry): string {
  return `v${t.version} → v${t.latestVersion}`;
}

/** diff 스텝 1행의 날짜 표기 — kind별로 구/신 조합이 다르다(brief: "old/new dates per step when present"). */
export function stepDateLabel(s: ApplyStepDiff): string {
  const oldD = s.oldSrtDate ? formatYmd(s.oldSrtDate) : null;
  const newD = s.newSrtDate ? formatYmd(s.newSrtDate) : null;
  if (oldD && newD && oldD !== newD) return `${oldD} → ${newD}`;
  if (oldD && newD) return oldD; // 동일(자기재적용 등) — 화살표 없이 1회만 표시
  if (oldD) return oldD;
  if (newD) return newD;
  return "-";
}

/** 확인 다이얼로그/결과 요약 — kept/replaced/added/dropped 4수치 + baseDate(brief §③). */
export function summaryCounts(p: ApplyPreview): { label: string; value: number }[] {
  return [
    { label: "유지(keep)", value: p.kept },
    { label: "교체(replace)", value: p.replaced },
    { label: "추가(add)", value: p.added },
    { label: "삭제(drop)", value: p.dropped },
  ];
}

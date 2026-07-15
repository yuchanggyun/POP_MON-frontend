// app/(protected)/monit/hed/workers/_lib/constants.ts
import type { BuKey } from "./types";

// DR사업부: POP 데이터 없음(FactUnit 2/3/4만 실존) — 설계 §2 의도적 제외
export const BU_OPTIONS: ReadonlyArray<{ key: BuKey; label: string }> = [
  { key: "fe", label: "FE사업부" },
  { key: "cp", label: "CP사업부" },
  { key: "at", label: "AT사업부" },
];

// WorkStatus 5종 (실측: 2000278001~005) — 라벨은 서버 디코딩명 사용, 색만 매핑 (라이트)
export const STATUS_BADGE: Record<number, string> = {
  2000278001: "border-sky-200 bg-sky-50 text-sky-700", // 작업시작
  2000278002: "border-amber-200 bg-amber-50 text-amber-700", // 작업중단
  2000278003: "border-slate-200 bg-slate-100 text-slate-600", // 자동종료
  2000278004: "border-emerald-200 bg-emerald-50 text-emerald-700", // 작업완료
  2000278005: "border-rose-200 bg-rose-50 text-rose-700", // 비가동
};
export const STATUS_BADGE_DEFAULT = "border-slate-200 bg-slate-50 text-slate-500";

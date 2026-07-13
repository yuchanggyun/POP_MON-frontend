// app/(protected)/monit/hed/workers/_lib/constants.ts
import type { BuKey } from "./types";

// DR사업부: POP 데이터 없음(FactUnit 2/3/4만 실존) — 설계 §2 의도적 제외
export const BU_OPTIONS: ReadonlyArray<{ key: BuKey; label: string }> = [
  { key: "fe", label: "FE사업부" },
  { key: "cp", label: "CP사업부" },
  { key: "at", label: "AT사업부" },
];

// WorkStatus 5종 (실측: 2000278001~005) — 라벨은 서버 디코딩명 사용, 색만 매핑
export const STATUS_BADGE: Record<number, string> = {
  2000278001: "border-sky-500/40 bg-sky-500/15 text-sky-300", // 작업시작
  2000278002: "border-amber-500/40 bg-amber-500/15 text-amber-300", // 작업중단
  2000278003: "border-slate-500/40 bg-slate-500/15 text-slate-300", // 자동종료
  2000278004: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300", // 작업완료
  2000278005: "border-rose-500/40 bg-rose-500/15 text-rose-300", // 비가동
};
export const STATUS_BADGE_DEFAULT =
  "border-slate-600/40 bg-slate-600/15 text-slate-400";

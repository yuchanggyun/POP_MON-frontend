// app/(protected)/monit/hed/wip/_lib/badge.ts — 정체일수 배지 4단계 (스펙 §4) + 화석
export interface Badge {
  label: string;
  cls: string;
}

export const badgeOf = (staleDays: number): Badge => {
  if (staleDays >= 30)
    return { label: "30일 이상 정체", cls: "border-rose-500/50 bg-rose-500/15 text-rose-300" };
  if (staleDays >= 10)
    return { label: "10일 이상 정체", cls: "border-amber-500/50 bg-amber-500/15 text-amber-300" };
  if (staleDays >= 5)
    return { label: "5일 이상 정체", cls: "border-sky-500/50 bg-sky-500/15 text-sky-300" };
  return { label: "5일 이내 대기", cls: "border-slate-500/50 bg-slate-500/15 text-slate-300" };
};

export const FOSSIL_BADGE: Badge = {
  label: "60일+ 무활동",
  cls: "border-violet-500/50 bg-violet-500/15 text-violet-300",
};

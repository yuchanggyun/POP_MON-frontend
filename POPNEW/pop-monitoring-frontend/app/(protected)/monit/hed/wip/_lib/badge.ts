// app/(protected)/monit/hed/wip/_lib/badge.ts — 정체일수 배지 4단계 (스펙 §4) + 화석
export interface Badge {
  label: string;
  cls: string;
}

export const badgeOf = (staleDays: number): Badge => {
  if (staleDays >= 30)
    return { label: "30일 이상 정체", cls: "border-rose-200 bg-rose-50 text-rose-700" };
  if (staleDays >= 10)
    return { label: "10일 이상 정체", cls: "border-amber-200 bg-amber-50 text-amber-700" };
  if (staleDays >= 5)
    return { label: "5일 이상 정체", cls: "border-sky-200 bg-sky-50 text-sky-700" };
  return { label: "5일 이내 대기", cls: "border-slate-200 bg-slate-100 text-slate-600" };
};

export const FOSSIL_BADGE: Badge = {
  label: "60일+ 무활동",
  cls: "border-violet-200 bg-violet-50 text-violet-700",
};

// app/(protected)/monit/hed/_lib/utils.ts
export const fmtInt = (n: number | null | undefined): string =>
  n == null ? "–" : Math.round(n).toLocaleString("ko-KR");

export const fmt1 = (n: number | null | undefined): string =>
  n == null
    ? "–"
    : (Math.round(n * 10) / 10).toLocaleString("ko-KR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });

export const formatTime = (d: Date | null): string =>
  d ? d.toLocaleTimeString("ko-KR", { hour12: false }) : "-";

export function fmtErrRate(total: number, err: number): string {
  if (total <= 0) return "0.0%";
  return ((err / total) * 100).toFixed(1) + "%";
}

export function fmtMs(n: number): string {
  return n >= 1000 ? (n / 1000).toFixed(1) + "s" : Math.round(n) + "ms";
}

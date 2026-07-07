// app/(protected)/pop/proc-type-work/_lib/format.ts
// 공수 파싱 + 히트 스케일 버킷 (식별 개선 뷰)
//
// 히트 팔레트: dataviz 레퍼런스 sequential blue 램프 step 100/200/300/550.
// 단조성·인접 CVD 분리(ΔE 15.7) 검증기 통과, 값 라벨 상시 표기로 대비 WARN 해소.
// 텍스트 잉크: step 100~300은 진한 잉크(≥4.5:1), step 550은 흰색(6.6:1).

export interface HeatBucket {
  /** 상한(분, exclusive). 마지막 버킷은 Infinity */
  maxMin: number;
  bg: string;
  ink: string;
  subInk: string;
  label: string;
}

/** 버킷 경계: SP 표준공수 산식(1일=480분, 08:30~18:00) 기준 2h/1일/3일 */
export const HEAT_BUCKETS: HeatBucket[] = [
  { maxMin: 120, bg: "#cde2fb", ink: "#1b2430", subInk: "#4d5d70", label: "2h 미만" },
  { maxMin: 480, bg: "#9ec5f4", ink: "#1b2430", subInk: "#3d4f63", label: "2~8h" },
  { maxMin: 1440, bg: "#6da7ec", ink: "#12233d", subInk: "#25384f", label: "8~24h" },
  { maxMin: Number.POSITIVE_INFINITY, bg: "#1c5cab", ink: "#ffffff", subInk: "#d5e4f5", label: "24h 초과" },
];

export function bucketOf(min: number): HeatBucket {
  for (const b of HEAT_BUCKETS) {
    if (min < b.maxMin) return b;
  }
  return HEAT_BUCKETS[HEAT_BUCKETS.length - 1];
}

/** '49:30' (H:MM) → 분. 형식 불일치 시 null */
export function parseHoursToMin(value: string): number | null {
  const m = /^(\d+):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** '85시간 0분' → 분. 형식 불일치 시 null */
export function parseKoreanHoursToMin(value: string): number | null {
  const m = /^(\d+)\s*시간\s*(\d+)\s*분$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 분 → '49시간 30분' (툴팁용) */
export function formatMinKorean(min: number): string {
  return `${Math.floor(min / 60)}시간 ${min % 60}분`;
}

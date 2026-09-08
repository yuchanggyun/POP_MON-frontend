// app/(protected)/monit/cp/_config/monitoringLayout.ts

export type LayoutSection = {
  key: string;
  title: string;
  rows: number; // 이 섹션이 차지하는 행의 개수
  cols: number; // 이 섹션이 차지하는 열의 개수
  gridRow: string; // CSS Grid의 grid-row 값 (예: "1 / 3")
  gridColumn: string; // CSS Grid의 grid-column 값 (예: "1 / 7")
  procKeys: string[]; // driveUnitAssembly, mainAssembly 등의 키
  accent: string;
  tint: string;
  variant?: "normal" | "compact" | "minimal"; // GridCell 레이아웃 variant
  zone?: "left" | "right";
  // 셀에 공정명을 함께 표시한다. 여러 공정을 한 섹션에 묶는 '기타공정'처럼
  // 모델/시리얼만으로는 어느 공정인지 알 수 없는 섹션에 켠다.
  showProcessName?: boolean;
  // 섹션 칸수(rows × cols)를 넘겨도 잘라내지 않고 행을 늘려 전부 표시한다.
  showAll?: boolean;
};

export const LAYOUT_CONFIG: LayoutSection[] = [
  {
    key: "main",
    title: "메인조립",
    rows: 2,
    cols: 6,
    gridRow: "1 / 3", // row 1-2
    gridColumn: "1 / 7", // col 1-6
    procKeys: ["mainAssembly"],
    accent: "#805AD5", // 메인조립 색상
    tint: "#EEE9FA",
  },
  {
    key: "chassis",
    title: "샤시탑재",
    rows: 2,
    cols: 1,
    gridRow: "1 / 3", // row 1-2
    gridColumn: "7 / 8", // col 7
    procKeys: ["chassisMount"],
    accent: "#2B6CB0", // 붐조립 색상 참고
    tint: "#E7F0FA",
  },
  {
    key: "chassis-mod",
    title: "샤시개조",
    rows: 1,
    cols: 2,
    gridRow: "1 / 2", // row 1
    gridColumn: "8 / 10", // col 8-9
    procKeys: ["chassisModification"],
    accent: "#D97706",
    tint: "#FEF3C7",
    variant: "compact",
    zone: "right",
  },
  {
    key: "accessory",
    title: "액세서리",
    rows: 1,
    cols: 2,
    gridRow: "2 / 3", // row 2
    gridColumn: "8 / 10", // col 8-9
    procKeys: ["accessory"],
    accent: "#059669",
    tint: "#D1FAE5",
    variant: "compact",
    zone: "right",
  },
  {
    key: "core-pump",
    title: "코어펌프",
    rows: 3,
    cols: 1,
    gridRow: "3 / 6", // row 3-5
    gridColumn: "1 / 2", // col 1
    procKeys: ["corePumpAssembly"],
    accent: "#2F855A", // 코어펌프조립 색상
    tint: "#E6F4EA",
  },
  {
    key: "drive-unit",
    title: "드라이브 유닛",
    rows: 3,
    cols: 2,
    gridRow: "3 / 6", // row 3-5
    gridColumn: "2 / 4", // col 2-3
    procKeys: ["driveUnitAssembly"],
    accent: "#3A7CA5", // 드라이브유닛조립 색상
    tint: "#E2F0F7",
  },
  {
    key: "leg",
    title: "레그조립",
    rows: 3,
    cols: 2,
    gridRow: "3 / 6", // row 3-5
    gridColumn: "4 / 6", // col 4-5
    procKeys: ["legAssembly"],
    accent: "#4C6FFF", // 레그조립 색상
    tint: "#E8ECFB",
  },
  {
    key: "etc",
    title: "기타공정",
    rows: 3,
    cols: 2,
    gridRow: "3 / 6", // row 3-5
    gridColumn: "6 / 8", // col 6-7
    procKeys: [
      "boomAssembly",
      "boomMount",
      "painting",
      "body",
      "electric",
      "ladder",
      "turntable",
      "waterPump",
      "breakerAssembly",
      "idle",
    ],
    accent: "#6B7280",
    tint: "#F3F4F6",
    showProcessName: true,
    showAll: true,
  },
  {
    key: "test",
    title: "시험",
    rows: 1,
    cols: 2,
    gridRow: "3 / 4", // row 3
    gridColumn: "8 / 10", // col 8-9
    procKeys: ["test"],
    accent: "#B7791F", // 시험 색상
    tint: "#FBF1DE",
    variant: "compact",
    zone: "right",
  },
  {
    key: "final-check",
    title: "완성검사",
    rows: 1,
    cols: 2,
    gridRow: "4 / 5", // row 4
    gridColumn: "8 / 10", // col 8-9
    procKeys: ["finalInspection"],
    accent: "#C53030", // 완성검사 색상
    tint: "#FBE8E8",
    variant: "compact",
    zone: "right",
  },
  {
    key: "confirm-check",
    title: "확인검사",
    rows: 1,
    cols: 2,
    gridRow: "5 / 6", // row 5
    gridColumn: "8 / 10", // col 8-9
    procKeys: ["confirmInspection"],
    accent: "#DC2626",
    tint: "#FEE2E2",
    variant: "compact",
    zone: "right",
  },
];

export const LAYOUT_PROCESS_KEYS = Array.from(
  new Set(LAYOUT_CONFIG.flatMap((section) => section.procKeys)),
);

// daily/grid 전용: 외부 그리드 70컬럼 기준 (상단 밴드 6:4 분할 + 하단 밴드 기존 7컬럼 비율 보존)
// - 메인조립 6×3, 샤시탑재 4×3 (2026-07-03 요청), 우측 존은 gridSplit [75, 25]로 확대
export const DAILY_LEFT_GRID_COLS = 70;
export const DAILY_GRID_SPLIT: [number, number] = [75, 25];

const DAILY_OVERRIDES: Record<
  string,
  Pick<LayoutSection, "rows" | "cols" | "gridColumn">
> = {
  main: { rows: 3, cols: 6, gridColumn: "1 / 43" },
  chassis: { rows: 3, cols: 4, gridColumn: "43 / 71" },
  "core-pump": { rows: 3, cols: 3, gridColumn: "1 / 16" },
  "drive-unit": { rows: 3, cols: 3, gridColumn: "16 / 31" },
  leg: { rows: 3, cols: 4, gridColumn: "31 / 51" },
  etc: { rows: 3, cols: 4, gridColumn: "51 / 71" },
};

export const DAILY_LAYOUT_CONFIG: LayoutSection[] = LAYOUT_CONFIG.map((section) => ({
  ...section,
  ...(DAILY_OVERRIDES[section.key] ?? {
    // 우측 존 섹션: 내부 셀 그리드만 기존 파생 규칙(×2) 유지
    rows: section.rows,
    cols: section.cols * 2,
    gridColumn: section.gridColumn,
  }),
  variant: "minimal" as const,
}));

export const DAILY_LAYOUT_PROCESS_KEYS = Array.from(
  new Set(DAILY_LAYOUT_CONFIG.flatMap((section) => section.procKeys)),
);



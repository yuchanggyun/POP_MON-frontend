// app/(protected)/monit/cp/_lib/constants.ts

import type { ProcessDef } from "./types";

export const PROCESS_DEFS: ProcessDef[] = [
  { key: "PROC_1", title: "드라이브유닛조립", accent: "#3A7CA5", tint: "#E2F0F7" },
  { key: "PROC_2", title: "코어펌프조립", accent: "#2F855A", tint: "#E6F4EA" },
  { key: "PROC_3", title: "레그조립", accent: "#4C6FFF", tint: "#E8ECFB" },
  { key: "PROC_4", title: "메인조립", accent: "#805AD5", tint: "#EEE9FA" },
  { key: "PROC_5", title: "시험", accent: "#B7791F", tint: "#FBF1DE" },
  { key: "PROC_6", title: "완성검사", accent: "#C53030", tint: "#FBE8E8" },
  { key: "PROC_7", title: "붐조립", accent: "#2B6CB0", tint: "#E7F0FA" },
];

export const REFRESH_MS = 10_000;
export const STANDARD_WORK_HOURS = 8.5;

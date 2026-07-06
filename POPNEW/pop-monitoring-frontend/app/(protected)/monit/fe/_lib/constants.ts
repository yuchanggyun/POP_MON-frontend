// app/(protected)/monit/fe/_lib/constants.ts

import type { FeSectionDef } from "./types";

export const FACT_UNIT = 3;
export const REFRESH_MS = 10_000;
/** 기준공수: 작업인원 × 8.5h (08:30~12:00 + 13:00~18:00) */
export const STANDARD_WORK_HOURS = 8.5;

export const IDLE_NAME = "비가동_기타작업";
export const UNNAMED = "(공정명 미표기)";

/**
 * FE 조립 라인 섹션 레이아웃 (2026-07-03 /api/today-grid?factUnit=3 실측 기준)
 *
 * 실측 결과 PROC_N 컬럼은 공정과 1:1이 아니다:
 *  - PROC_1에 '사다리조립'과 'FE_굴절붐 굴절붐 조립'이 행별로 혼재
 *  - PROC_2/PROC_4가 동일 공정명('아웃트리거 조립 및 탑재') 공유
 * 따라서 섹션은 카드 텍스트 2번째 줄(공정명) 기준으로 그룹핑한다.
 * '비가동_기타작업'(PROC_14)은 우측 뮤트 리스트 패널로 표시.
 * 아래 목록에 없는 공정명이 새로 나타나면 하단에 자동 섹션으로 추가된다.
 *
 * 외곽 그리드: 14컬럼 × 3행 밴드. area = 'rowStart / colStart / rowEnd / colEnd'
 */
export const SECTIONS: FeSectionDef[] = [
  { name: "서브프레임그룹 조립", area: "1 / 1 / 4 / 3", cols: 1, minRows: 3, variant: "normal" },
  { name: "사다리조립", area: "1 / 3 / 2 / 5", cols: 1, minRows: 1, variant: "normal" },
  { name: "FE_굴절붐 굴절붐 조립", area: "1 / 5 / 2 / 7", cols: 1, minRows: 1, variant: "normal" },
  { name: "아웃트리거 조립 및 탑재", area: "1 / 7 / 2 / 10", cols: 2, minRows: 1, variant: "compact" },
  { name: "통합블럭 조립 및 탑재", area: "1 / 10 / 2 / 13", cols: 2, minRows: 1, variant: "compact" },
  { name: "하부 프레임 전기", area: "2 / 3 / 3 / 5", cols: 1, minRows: 1, variant: "normal" },
  { name: "턴테이블 조립 및 탑재", area: "2 / 5 / 3 / 7", cols: 1, minRows: 1, variant: "normal" },
  { name: "샤시 마운팅", area: "2 / 7 / 3 / 10", cols: 2, minRows: 1, variant: "compact" },
  { name: "도장 전 바디", area: "2 / 10 / 3 / 13", cols: 2, minRows: 1, variant: "compact" },
  { name: "도장 후 바디", area: "3 / 3 / 4 / 6", cols: 2, minRows: 1, variant: "compact" },
  { name: "도장 후 전기", area: "3 / 6 / 4 / 9", cols: 2, minRows: 1, variant: "compact" },
  { name: "턴테이블 조립_도장 후", area: "3 / 9 / 4 / 11", cols: 1, minRows: 1, variant: "normal" },
  { name: "상부탑재/전기작업", area: "3 / 11 / 4 / 13", cols: 1, minRows: 1, variant: "normal" },
];

export const IDLE_AREA = "1 / 13 / 4 / 15";

export const KNOWN_NAMES = new Set<string>([
  ...SECTIONS.map((s) => s.name),
  IDLE_NAME,
]);

/** 공정별 배경 틴트 (섹션 인덱스 순환, 13색) */
export const PROC_TINT_COLORS = [
  "#E8F4F8", // 연한 청록
  "#E3F2E8", // 연한 민트
  "#E8EEF4", // 연한 블루그레이
  "#F0EDE8", // 연한 베이지
  "#E8E8F0", // 연한 라벤더그레이
  "#E3F4F4", // 연한 시안
  "#F0F0E8", // 연한 아이보리
  "#E8F4ED", // 연한 그린그레이
  "#F0E8EC", // 연한 로즈그레이
  "#E4F4FF", // 연한 스카이블루
  "#E4FFF4", // 연한 민트
  "#F4E8F0", // 연한 핑크그레이
  "#F0F4E8", // 연한 옐로우그레이
];

/** 공정별 악센트 (섹션 인덱스 순환, 13색) */
export const PROC_ACCENT_COLORS = [
  "#5B8C9F", // 청록
  "#6B9B7F", // 민트그린
  "#5B7C9F", // 블루그레이
  "#9B8B6F", // 브라운그레이
  "#7B7B9F", // 퍼플그레이
  "#5B9B9B", // 틸
  "#9B9B6F", // 올리브
  "#6B9B8B", // 시그린
  "#9B6B7B", // 로즈그레이
  "#4A7C9F", // 진한 블루
  "#5B9B7F", // 진한 그린
  "#9B6B8F", // 핑크그레이
  "#9B9B5B", // 옐로우그린
];

export const IDLE_ACCENT = "#6B7280";
export const IDLE_TINT = "#F3F4F6";

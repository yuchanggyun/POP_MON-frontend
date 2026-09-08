// app/(protected)/monit/dr/_config/drLayout.ts
//
// DR 7단 파이프라인 레이아웃.
//
// DR 공정은 서브조립 1(작업장치조립) + 직렬 본류 6 이라 좌→우 한 줄로 흐름이 그대로 읽힌다.
// CP 처럼 우측 검사 존을 두지 않는다(DR_GRID_SPLIT 두 번째 값 0).
//
// procKeys 는 백엔드 PROC_MAP 의 processName 이다
//   — pop-monitoring-backend/src/api/cp/assembly/constants/proc-map.const.ts (DR 7종, 2026-09-08 추가)
// 공정 원천: EVDM_TPDPOPProcType 317~323 (2026-09-05 운영 등록)
//   측정: ERP-DB-MAIN / EVDM · 2026-09-08 09:47 · READ-ONLY
//
// 색상은 CP 팔레트를 재사용한다 — 두 화면을 오가는 관리자에게 색 의미가 어긋나면 안 된다
// (보라=메인 조립, 적색=검사, 파랑=서브조립).
//
// 판독성: DR 은 저볼륨 라인이라(최근 1년 THD 11기종 ≈90대 ≒ 월 7~8대, 호기 리드타임 16~17일)
// 섹션당 동시 카드가 1~3장이다. 7칸이어도 카드 하나가 1920 TV 기준 ≈270px 를 받아
// CP 의 좁은 칸(코어펌프 ≈103px)에서 났던 모델명 잘림은 재발하지 않는다.
//
// DTH(드릴리그) 표준이 나중에 붙으면 이 배열에 섹션을 추가해 흡수한다.

import type { LayoutSection } from "../../_shared/_config/layoutTypes";

/** 좌측 그리드: 7공정 = 7열 × 1행 */
export const DR_GRID_COLS = 7;
export const DR_GRID_ROWS = 1;
/** 우측 존 없음 */
export const DR_GRID_SPLIT: [number, number] = [100, 0];

export const DR_LAYOUT_CONFIG: LayoutSection[] = [
  {
    key: "work-device",
    title: "작업장치조립",
    rows: 1,
    cols: 1,
    gridRow: "1 / 2",
    gridColumn: "1 / 2",
    procKeys: ["drWorkDeviceAssembly"], // ProcTypeSeq 317
    accent: "#3A7CA5", // CP 드라이브유닛 — 서브조립 파랑
    tint: "#E2F0F7",
    showAll: true,
  },
  {
    key: "lower",
    title: "하부공정",
    rows: 1,
    cols: 1,
    gridRow: "1 / 2",
    gridColumn: "2 / 3",
    procKeys: ["drLowerProcess"], // 318
    accent: "#2F855A",
    tint: "#E6F4EA",
    showAll: true,
  },
  {
    key: "main",
    title: "메인공정",
    rows: 1,
    cols: 1,
    gridRow: "1 / 2",
    gridColumn: "3 / 4",
    procKeys: ["drMainProcess"], // 319
    accent: "#805AD5", // CP 메인조립과 같은 보라
    tint: "#EEE9FA",
    showAll: true,
  },
  {
    key: "electric",
    title: "전장공정",
    rows: 1,
    cols: 1,
    gridRow: "1 / 2",
    gridColumn: "4 / 5",
    procKeys: ["drElectricProcess"], // 320
    accent: "#4C6FFF",
    tint: "#E8ECFB",
    showAll: true,
  },
  {
    key: "upper",
    title: "상부공정",
    rows: 1,
    cols: 1,
    gridRow: "1 / 2",
    gridColumn: "5 / 6",
    procKeys: ["drUpperProcess"], // 321
    accent: "#2B6CB0",
    tint: "#E7F0FA",
    showAll: true,
  },
  {
    key: "ship",
    title: "출하공정",
    rows: 1,
    cols: 1,
    gridRow: "1 / 2",
    gridColumn: "6 / 7",
    procKeys: ["drShipProcess"], // 322
    accent: "#B7791F",
    tint: "#FBF1DE",
    showAll: true,
  },
  {
    key: "inspect",
    title: "장비검수",
    rows: 1,
    cols: 1,
    gridRow: "1 / 2",
    gridColumn: "7 / 8",
    procKeys: ["drEquipInspection"], // 323
    accent: "#C53030", // CP 완성검사와 같은 적색
    tint: "#FBE8E8",
    showAll: true,
  },
];

export const DR_LAYOUT_PROCESS_KEYS = Array.from(
  new Set(DR_LAYOUT_CONFIG.flatMap((section) => section.procKeys)),
);

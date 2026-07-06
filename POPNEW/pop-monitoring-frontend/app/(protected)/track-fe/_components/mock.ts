// app/(protected)/track-fe/_components/mock.ts
import type { LotSummary } from "@/app/(protected)/track/_components/types";
import type { LotDetailFE } from "./types";

export const MOCK_FE_SUMMARIES: LotSummary[] = [
  {
    lotId: "fe-1",
    lotCode: "EFR22",
    machineCode: "EFR22",
    sequence: 2025001,
    status: "IN_PROGRESS",
    progressPct: 49,
    updatedAtText: "17:21:02",
  },
  {
    lotId: "fe-2",
    lotCode: "ERL33C",
    machineCode: "ERL33C",
    sequence: 2025005,
    status: "IN_PROGRESS",
    progressPct: 56,
    updatedAtText: "17:21:02",
  },
  {
    lotId: "fe-3",
    lotCode: "ERL35C",
    machineCode: "ERL35C",
    sequence: 2025002,
    status: "IN_PROGRESS",
    progressPct: 41,
    updatedAtText: "17:21:02",
  },
  {
    lotId: "fe-4",
    lotCode: "ERL35C",
    machineCode: "ERL35C",
    sequence: 2025001,
    status: "IN_PROGRESS",
    progressPct: 47,
    updatedAtText: "17:21:02",
  },
  {
    lotId: "fe-5",
    lotCode: "ERL53",
    machineCode: "ERL53",
    sequence: 2026002,
    status: "IN_PROGRESS",
    progressPct: 3,
    updatedAtText: "17:21:02",
  },
];

export const MOCK_FE_DETAILS: Record<string, LotDetailFE> = {
  "fe-2": {
    lotId: "fe-2",
    machineCode: "ERL33C",
    sequence: 2025005,
    progressPct: 56,
    startDate: "2025-01-01",
    endDate: "2025-12-31",
    totalHoursText: "1185.0h",
    processes: [
      { id: "p1", name: "사다리제관", status: "IN_PROGRESS", durationText: "330시간 20분" },
      { id: "p2", name: "사다리조립", status: "NOT_STARTED", durationText: "94시간 24분" },
      { id: "p3", name: "샤시 개조 공정", status: "NOT_STARTED" },
      { id: "p4", name: "서브프레임그룹 조립", status: "NOT_STARTED", durationText: "23시간 30분" },
      { id: "p5", name: "아웃트리거 조립 및 탑재", status: "NOT_STARTED", durationText: "23시간 31분" },

      { id: "p6", name: "통합블럭 조립 및 탑재", status: "NOT_STARTED", durationText: "9시간 30분" },
      { id: "p7", name: "플랫폼 조립", status: "NOT_STARTED", durationText: "8시간 30분" },
      { id: "p8", name: "하부 프레임 전기", status: "NOT_STARTED", durationText: "45시간 0분" },
      { id: "p9", name: "기능품 그룹 조립 및 탑재", status: "IN_PROGRESS", durationText: "5시간 31분" },
      { id: "p10", name: "턴테이블 조립 및 탑재", status: "IN_PROGRESS", durationText: "9시간 18분" },

      { id: "p11", name: "샤시 사전 작업", status: "IN_PROGRESS", durationText: "65시간 37분" },
      { id: "p12", name: "샤시 마운팅", status: "NOT_STARTED", durationText: "24시간 55분" },
      { id: "p13", name: "도장 전 바디", status: "NOT_STARTED", durationText: "65시간 0분" },
      { id: "p14", name: "1차 검사", status: "NOT_STARTED" },
      { id: "p15", name: "도장", status: "NOT_STARTED" },

      { id: "p16", name: "도장 후 바디", status: "IN_PROGRESS", durationText: "50시간 30분" },
      { id: "p17", name: "도장 후 전기", status: "IN_PROGRESS", durationText: "88시간 30분" },
      { id: "p18", name: "턴테이블 조립_도장 후", status: "NOT_STARTED", durationText: "55시간 0분" },
      { id: "p19", name: "상부탑재/전기작업", status: "NOT_STARTED", durationText: "137시간 0분" },
      { id: "p20", name: "바스켓 조립 및 탑재", status: "NOT_STARTED", durationText: "47시간 0분" },

      { id: "p21", name: "자체 테스트", status: "NOT_STARTED" },
      { id: "p22", name: "1차 전장 세팅", status: "NOT_STARTED" },
      { id: "p23", name: "데칼/반사지", status: "NOT_STARTED" },
      { id: "p24", name: "안전검사", status: "NOT_STARTED" },
      { id: "p25", name: "전기 안전검사 이후", status: "NOT_STARTED" },
    ],
  },
};

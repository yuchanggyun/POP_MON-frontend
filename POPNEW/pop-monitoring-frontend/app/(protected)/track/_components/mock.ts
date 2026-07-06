// app/(protected)/track/_components/mock.ts
import type { LotDetail, LotSummary } from "./types";

export const MOCK_LOT_SUMMARIES: LotSummary[] = [
  {
    lotId: "lot-1",
    lotCode: "CP202512080085",
    machineCode: "CP42RZ1",
    sequence: 1037,
    status: "IN_PROGRESS",
    progressPct: 7,
    updatedAtText: "16:48:06",
  },
  {
    lotId: "lot-2",
    lotCode: "CP202512040003",
    machineCode: "CP51RZ1",
    sequence: 7,
    status: "IN_PROGRESS",
    progressPct: 21,
    updatedAtText: "16:48:06",
  },
  {
    lotId: "lot-3",
    lotCode: "CP202511010007",
    machineCode: "CP61RZ1",
    sequence: 82,
    status: "IN_PROGRESS",
    progressPct: 29,
    updatedAtText: "16:48:06",
  },
  {
    lotId: "lot-4",
    lotCode: "CP202511010006",
    machineCode: "CP61RZ1",
    sequence: 81,
    status: "IN_PROGRESS",
    progressPct: 43,
    updatedAtText: "16:48:06",
  },
];

export const MOCK_LOT_DETAILS: Record<string, LotDetail> = {
  "lot-3": {
    lotId: "lot-3",
    machineCode: "CP37ZXJ",
    sequence: 1032,
    progressPct: 50,
    startDate: "2025-11-28",
    endDate: "2025-12-10",
    processes: [
      { id: "p1", name: "CP_BP_드라이브유닛조립", status: "DONE", durationText: "0시간 0분", finishedAtText: "20251128" },
      { id: "p2", name: "CP_BP_코어펌프조립", status: "DONE", durationText: "33시간 37분", finishedAtText: "20251203" },
      { id: "p3", name: "CP_BP_레그조립", status: "DONE", durationText: "7시간 50분", finishedAtText: "20251210" },
      { id: "p4", name: "샤시 개조 공정", status: "DONE", durationText: "0시간 0분", finishedAtText: "20251204" },
      { id: "p5", name: "CP_BP_메인조립", status: "DONE", durationText: "111시간 43분", finishedAtText: "20251205" },

      { id: "p6", name: "CP_BP_샤시탑재", status: "DONE", durationText: "12시간 53분", finishedAtText: "20251208" },
      { id: "p7", name: "CP_BP_툴탑재", status: "DONE", durationText: "0시간 0분", finishedAtText: "20251209" },
      { id: "p8", name: "CP_BP_시험", status: "NOT_STARTED" },
      { id: "p9", name: "CP_BP_도장", status: "NOT_STARTED" },
      { id: "p10", name: "CP_BP_액세서리", status: "NOT_STARTED" },

      { id: "p11", name: "CP_BP_완성검사", status: "NOT_STARTED" },
      { id: "p12", name: "CP_BP_확인검사", status: "NOT_STARTED" },
      { id: "p13", name: "CP_BP_비가동", status: "NOT_STARTED" },
      { id: "p14", name: "CP_BP_부조립", status: "NOT_STARTED" },
      { id: "p15", name: " ", status: "NOT_STARTED" },
    ],
  },

  // 다른 lot 선택 시 보여줄 간단 detail
  "lot-1": {
    lotId: "lot-1",
    machineCode: "CP42RZ1",
    sequence: 1037,
    progressPct: 7,
    startDate: "2025-12-08",
    endDate: "2025-12-20",
    processes: Array.from({ length: 10 }).map((_, i) => ({
      id: `x-${i}`,
      name: `CP_BP_공정${i + 1}`,
      status: i < 1 ? "IN_PROGRESS" : "NOT_STARTED",
      durationText: i < 1 ? "2시간 10분" : undefined,
      finishedAtText: i < 1 ? "20251208" : undefined,
    })),
  },

  "lot-2": {
    lotId: "lot-2",
    machineCode: "CP51RZ1",
    sequence: 7,
    progressPct: 21,
    startDate: "2025-12-04",
    endDate: "2025-12-18",
    processes: Array.from({ length: 10 }).map((_, i) => ({
      id: `y-${i}`,
      name: `CP_BP_공정${i + 1}`,
      status: i < 2 ? "DONE" : i === 2 ? "IN_PROGRESS" : "NOT_STARTED",
      durationText: i < 3 ? "1시간 20분" : undefined,
      finishedAtText: i < 2 ? `2025120${i + 4}` : undefined,
    })),
  },

  "lot-4": {
    lotId: "lot-4",
    machineCode: "CP61RZ1",
    sequence: 81,
    progressPct: 43,
    startDate: "2025-12-09",
    endDate: "2025-12-23",
    processes: Array.from({ length: 10 }).map((_, i) => ({
      id: `z-${i}`,
      name: `CP_BP_공정${i + 1}`,
      status: i < 4 ? "DONE" : "NOT_STARTED",
      durationText: i < 4 ? "3시간 5분" : undefined,
      finishedAtText: i < 4 ? `2025121${i}` : undefined,
    })),
  },
};

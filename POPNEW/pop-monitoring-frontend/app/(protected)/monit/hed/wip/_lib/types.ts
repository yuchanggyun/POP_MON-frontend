// app/(protected)/monit/hed/wip/_lib/types.ts — 백엔드 WipData DTO 미러
export type BuKey = "fe" | "cp" | "at";
export type WipGroup = "jegwan" | "assembly";

export interface WipUnit {
  prodPlanSeq: number;
  model: string;
  serialNo: string;
  lastActDate: string;
  staleDays: number;
  fossil: boolean;
}

export interface WipLocation {
  procLocSeq: number;
  procLocName: string;
  group: WipGroup;
  units: WipUnit[];
}

export interface WipSummary {
  liveUnits: number;
  fossilUnits: number;
  unmappedUnits: number;
}

export interface WipData {
  bu: BuKey;
  bizUnit: number;
  factUnit: number;
  generatedAt: string;
  summary: WipSummary;
  locations: WipLocation[];
}

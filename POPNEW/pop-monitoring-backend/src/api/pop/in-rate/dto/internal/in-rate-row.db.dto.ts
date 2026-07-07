/**
 * POP 소요자재 입고정보 raw row (evdm_SPDPOPInRateQuery 재현, 2026-07-07 실DB 검증).
 * EVDM_TPDPOPInRate(사전집계) × _TDAUMinor(기종명) — 공정 5그룹 피벗,
 * InRateN 은 '■■■ 45.2% ' 형태의 텍스트, InQtyN 은 '44/317'.
 */
export type PopInRateRowDbDto = {
  BizUnit: number;
  SpecSeq: number;
  ModelSeq: number;
  ModelName: string;
  SerialNo: string;
  ProcTypeName1: string | null;
  InRate1: string | null;
  InQty1: string | null;
  ProcTypeName2: string | null;
  InRate2: string | null;
  InQty2: string | null;
  ProcTypeName3: string | null;
  InRate3: string | null;
  InQty3: string | null;
  ProcTypeName4: string | null;
  InRate4: string | null;
  InQty4: string | null;
  ProcTypeName5: string | null;
  InRate5: string | null;
  InQty5: string | null;
};

export type PopInRateFactUnitDbDto = {
  FactUnit: number;
  FactUnitName: string;
  BizUnit: number;
};

export type PopInRateSpecDbDto = {
  BizUnit: number;
  SpecSeq: number;
  SpecName: string;
};

export type PopInRateModelDbDto = {
  BizUnit: number;
  ModelSeq: number;
  ModelName: string;
};

export type PopInRateFiltersDbDto = {
  factUnits: PopInRateFactUnitDbDto[];
  specs: PopInRateSpecDbDto[];
  models: PopInRateModelDbDto[];
};

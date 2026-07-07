// app/(protected)/monit/fe/jegwan/_lib/types.ts

export type JegwanWorker = {
  empSeq: number;
  name: string;
  hours: number;
};

export type JegwanCard = {
  workSeq: number;
  zone: string;
  dan: string; // '1단'~'6단' | '보조레일' | '전체' | ''
  procName: string;
  modelName: string;
  serialNo: string;
  workStatus: number;
  statusLabel: string;
  workerCount: number;
  totalHours: number;
  workers: JegwanWorker[];
};

export type JegwanSummary = {
  activeZones: number;
  units: number;
  workers: number;
  totalHours: number;
};

export type JegwanDaily = {
  date: string; // 실제 표시 일자 YYYYMMDD
  requestedDate: string;
  autoFallback: boolean;
  cards: JegwanCard[];
  summary: JegwanSummary;
};

/** 고정 존 정의 — area = 'rowStart / colStart / rowEnd / colEnd' (14컬럼 × 3행 도면 배치) */
export type JegwanZoneDef = {
  name: string;
  area: string;
  labelOnly?: boolean;
  /** CP monitoringLayout 팔레트 (labelOnly 존은 생략) */
  accent?: string;
  tint?: string;
};

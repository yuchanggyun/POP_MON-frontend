// app/(protected)/monit/fe/_lib/types.ts

/** 백엔드 raw row: PROC_N 컬럼 → 카드 텍스트 | 행번호 | null */
export type FeTodayRow = Record<string, string | number | null>;

/** parseCard 결과 (그룹핑 메타 제외) */
export type FeParsedCard = {
  model: string;
  serial: string;
  procName: string;
  /** 표시용 문자열 — 추출 실패 시 "-" */
  workers: string;
  /** 표시용 문자열 — 추출 실패 시 "-" */
  hours: string;
  workerNames: string[];
};

/** 그룹핑된 카드 (원본 컬럼/행 추적 메타 포함) */
export type FeCard = FeParsedCard & {
  sourceKey: string;
  rowIndex: number;
};

export type FeSectionVariant = "normal" | "compact";

/** 고정 섹션 정의 — area = 'rowStart / colStart / rowEnd / colEnd' */
export type FeSectionDef = {
  name: string;
  area: string;
  cols: number;
  minRows: number;
  variant: FeSectionVariant;
};

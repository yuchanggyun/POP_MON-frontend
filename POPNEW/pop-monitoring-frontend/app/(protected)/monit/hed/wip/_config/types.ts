// app/(protected)/monit/hed/wip/_config/types.ts — 레이아웃 맵 타입 (순수 데이터)

/** 레이아웃의 한 칸. 복수 procLocSeq를 수용하면 통합칸(CP 기타공정 등) */
export type WipSlot = {
  key: string;
  title: string;
  procLocSeqs: number[];
  /** CSS grid-area "rowStart / colStart / rowEnd / colEnd" */
  gridArea: string;
  accent: string;
  tint: string;
};

export type WipLayout = {
  cols: number;
  rows: number;
  slots: WipSlot[];
};

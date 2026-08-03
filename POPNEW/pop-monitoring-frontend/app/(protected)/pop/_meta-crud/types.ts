// 추출기 JSON 스키마와 1:1 (ksystem_cli/scripts/extract_screen_meta.py)
// 실측 대조: screen-config/pop-meta/base-location.json (화면1, PgmSeq 2003588)
export interface SearchControl {
  name: string;
  caption: string;
  widget: "text" | "hidden" | "codehelp" | "date" | "period" | "file" | string;
  dataBlock: string;
  dataField: string;
  maxLength: number;
  codeHelpConst: number;
}

export interface ScreenColumn {
  col: number;
  title: string;
  dataField: string;
  cellType: number; // 0 텍스트 / 1 숫자 / 2 코드헬프 / 4 체크 / 6 일시
  hidden: boolean;
  readOnly: boolean;
  codeHelpConst: number;
  maxLength: number;
  decLength: number;
  /** 코드헬프(cellType 2) 컬럼의 동반 seq 필드. 있으면 SearchSelect가 이 필드에서 seq를 직접 읽는다
   *  (비유일 name 안전). 없으면 이름→seq 역룩업(화면1 폴백). 화면 config/behaviors가 주입. */
  seqField?: string;
}

export interface ScreenGrid {
  name: string;
  addRowsCount: number;
  columns: ScreenColumn[];
}

export interface ChainStep {
  sp: string;
  serviceSeq: number;
  methodSeq: number;
  via: "kwf" | "direct";
  input: "original" | "previous";
  transactionType: number;
}

export interface ScreenAction {
  event: string;
  visible: boolean;
  // "write": 재추출기가 직접 실테이블 UPDATE로 재분류한 액션(예: 화면9 일정변경). additive-only 1토큰
  // 추가(컨트롤러 승인, 2026-08-03) — 공유 타입이지만 동작 무변경. 화면9 config-drift.spec.ts가 드리프트를 감시.
  kind: "query" | "chain" | "write";
  steps: ChainStep[];
}

export interface ScreenConfig {
  pgmSeq: number;
  pgmId: string;
  caption: string;
  route: string;
  searchControls: SearchControl[];
  grids: ScreenGrid[];
  actions: ScreenAction[];
  deadItems: { methodSeq: number; executeSeq: number; reason: string }[];
  lua: {
    methodSeq: number;
    executeSeq: number;
    methodName: string;
    file: string;
    chars: number;
  }[];
}

/** 코드헬프 콤보 항목(seq/name). 백엔드 LookupRow(seq,name)와 1:1. */
export interface LookupRow {
  seq: number;
  name: string;
}

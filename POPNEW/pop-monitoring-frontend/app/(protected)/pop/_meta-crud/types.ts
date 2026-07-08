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
  cellType: number; // 0 텍스트 / 1 숫자 / 2 코드헬프 / 4 체크 / 6 날짜
  hidden: boolean;
  readOnly: boolean;
  codeHelpConst: number;
  maxLength: number;
  decLength: number;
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
  kind: "query" | "chain";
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

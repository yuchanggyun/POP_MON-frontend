// app/(protected)/pop/work-entry/_line/lineTheme.ts
// POP 실적등록 계열 공용 디자인 토큰 — 목업 정본 그대로 옮긴다.
// 소비자: 라인 전용 5종(fe/cp-assy/cp-fab/rd/at) · 라인 런처(lines) · 가상지시 실적등록(virt-work-entry).
//   ※ 파일 위치는 _line/ 그대로 둔다 — 라인 5종이 `./lineTheme` 상대경로로 쓰고 있어, 옮기면
//     운영 중인 5화면의 import 가 전부 바뀐다. 소비자가 늘었을 뿐 값은 같다.
// 근거(디자인 정본): docs/design-system/mockups/R3-Line.dc.html(CP/FE/RD) · R3-AT.dc.html(AT)
//   · R3-Lines.dc.html(런처) — 동일 토큰 공유. 상위 정본은 docs/design-system/DESIGN-SYSTEM.md(KSDS).
//
// 색·타이포·치수를 이 파일 한 곳에 모은다 — LineClient.tsx/lineGrids.tsx는 원칙적으로
// 여기서 값을 가져다 쓰고, 페이지 곳곳에 원색 hex·px를 직접 흩어놓지 않는다.
// ERP 상태색(작업중/공정이상/부분진행/완료/미진행/선택)은 재정의하지 않는다 — 정본은 그대로
// ../_lib/colors.ts의 ERP_COLORS/planRowColor/procStatusCellColor 다.
//
// CI 액센트 2개는 4역할로만 쓴다(목업 주석 원문):
//   ① 카드 상단 2px 바 ② 섹션 제목 앞 4px 세로 바 ③ 작업자 선택 인셋 바 ④ 주요 필터 버튼 채움
// 현대백화점그룹 CI 정본 HEX는 미확보 — 아래 두 값은 후보값이다(목업 주석 그대로 유지).

import type { CSSProperties } from "react";

/* ---------- CI 액센트 (후보값 — 정본 HEX 미확보) ---------- */
export const CI = "#008D62"; // 비텍스트 전용: 카드 상단바 · 섹션제목 세로바 · 선택 인셋바
export const CI_TEXT = "#006546"; // 텍스트 · 주요 버튼 채움 전용

/* ---------- 구조 색 (대비 실측값은 R3-Line.dc.html 상단 주석 참고) ---------- */
export const BORDER = "#78838f";
export const INK = "#18202b";
export const SUB = "#5c6675";
export const PAGE_BG = "#eef2f7";
export const HEADER_BG = "#eef2f5";
export const HEADER_TEXT = "#46505e";
export const SUMMARY_TEXT = "#12325e";
export const WARN = "#b3261e";
/** 데이터 로딩 실패 안내 문구 색(목업에는 없는 상태 — 기존 그리드 관례의 에러 빨강을 그대로 이식) */
export const LOAD_ERROR = "#c0264b";
/** 빈 목록 안내 문구 색 */
// [2026-09-08] 구값 #8a93a0 은 흰 배경 대비 3.11 로 WCAG 1.4.3(4.5:1) 미달이었다.
// KSDS §8.3 #17 이 지정한 교정값 SUB(#5c6675, 5.81)로 올린다 — 사용자 승인.
// 소비처: 라인 5종(lineGrids) + 외주 페이지 3파일(outsrc). 글자가 조금 진해질 뿐 배치는 그대로다.
export const EMPTY_TEXT = SUB;

/* ---------- 피드백 색 (KSDS §2.3.5 흡수표 — ks-tokens.css:48-51 값 그대로) ----------
 * ⚠ 이름 주의: 위의 WARN(#b3261e)은 KSDS 의 `--ks-danger` 다. KSDS `--ks-warn`(#8a5a00, 앰버)와
 *   다른 색이라 아래를 AMBER 로 둔다. WARN 을 재정의하면 라인 5종이 함께 바뀐다.
 * 대비(흰 배경): INFO 6.45 · SUCCESS 5.35 · AMBER 5.93 — 전부 4.5:1 통과.
 */
/** 정보·링크 (흡수: #1e6ad4 · #1e5fb4 · --pmx-info) */
export const INFO = "#1e5fa8";
export const INFO_SOFT = "#eaf2fb";
/** 성공·정상 (흡수: #3f9142 · #1f7a24 · #2E7D32 · #1F8A3B) */
export const SUCCESS = "#1a7a4a";
export const SUCCESS_SOFT = "#e7f4ed";
/** 주의·경고 앰버 (흡수: #b45309 · #ffe3a3 · --pmx-amber) */
export const AMBER = "#8a5a00";
export const AMBER_SOFT = "#fdf3e7";
/** 오류 배경 (흡수: #fdf1f3 · #f0c0c9) — 전경은 WARN */
export const DANGER_SOFT = "#fbeeed";

/* ---------- 선택 인셋 바 3종 (역할③ — ERP 상태색과 분리, colors.ts 절대값 재사용) ---------- */
// 선택 인셋 바 — ERP 선택색(#FFC4A5/#FDC2A7)을 그대로 쓰면 흰/옅은 배경 대비가 1.42·1.41 로
// 비텍스트 기준 3:1 에 크게 미달해 "선택된 행"이 식별되지 않는다(적대적 검수 R4 Critical C-1).
// 색조는 정본과 같은 주황-갈색 계열을 유지하고 명도만 낮춰 대비를 확보한다(7.83 / 7.67).
// 행 배경에는 여전히 정본 색의 옅은 톤(SELECT_*_BG)을 써서 원화면 색 의미를 보존한다.
export const SELECT_ZONE_PLAN = "#7a3c0c"; // 작업구역·생산계획(SS1/SS6) 선택 바
export const SELECT_PROC = "#7a3c0c"; // 공정(SS3) 선택 바 — 표가 서로 분리돼 있어 같은 색으로 통일
export const SELECT_ZONE_PLAN_BG = "#FFF4EC";
export const SELECT_PROC_BG = "#FFF1E9";
export const SELECT_WORKER_BG = "#e6f2f0"; // 작업자 선택 CI 인셋 바 배경(역할③)

/* ---------- 타이포 스케일 7단계 — 이 7개 외 크기 금지 (목업 §타이포 스케일) ---------- */
export const TYPE = {
  /** 필터 라벨·힌트·배지·보조/경고 문구 */
  T1: "text-[11px] font-semibold leading-[1.4]",
  /** 표 컬럼 헤더 */
  T2: "text-[12px] font-bold leading-[1.2]",
  /** 섹션 제목(카드 헤더 h2) */
  T2_SECTION: "text-[12px] font-bold leading-[1.25] tracking-[-0.01em]",
  /** 표 본문 셀(일반) */
  T3: "text-[13px] leading-[1.2]",
  /** 표 본문 셀(강조) · 상태 칩 */
  T3_BOLD: "text-[13px] font-bold leading-[1.2]",
  /** 필터 컨트롤 값 */
  T3_CTL: "text-[13px] leading-[1.4]",
  /** 작업구역명·작업자 이름·보조 버튼 */
  T4: "text-[15px] font-bold leading-[1.2]",
  /** 페이지 제목(h1) */
  T5: "text-[17px] font-bold leading-[1.25] tracking-[-0.01em]",
  /** 시작·종료 버튼 */
  T6: "text-[22px] font-bold",
  /** 선택 요약 라벨 */
  T7: "text-[28px] font-bold leading-[1.1]",
} as const;

/* ---------- 정적 컴포넌트 클래스 — 항상 동일한 값만(데이터 의존 색은 style로, 아래 함수 참고) ---------- */
export const CARD =
  "flex flex-col min-h-0 box-border rounded border border-[#78838f] bg-white shadow-[0_1px_2px_rgba(24,32,43,0.06)]";
/** 카드 상단 2px 액센트 바(역할①) */
export const CARD_ACCENT = "border-t-2 border-t-[#008D62]";
export const CARD_HEADER =
  "flex shrink-0 items-center gap-2 h-8 box-border border-b border-[#78838f] px-3";
/** 섹션 제목 앞 4px 세로 바(역할②) */
export const SECTION_BAR = "inline-block h-[14px] w-1 shrink-0 rounded-[1px] bg-[#008D62]";
export const SECTION_TITLE = `inline-flex items-center gap-1 ${TYPE.T2_SECTION} text-[#18202b] whitespace-nowrap`;
export const HINT = `${TYPE.T1} text-[#5c6675] whitespace-nowrap`;

/* ---------- 라인 런처(/pop/work-entry/lines) — 정본 R3-Lines.dc.html ----------
 * Tailwind 는 클래스 문자열을 정적 스캔한다. 여기 리터럴 hex 로 적힌 값만 CSS 가 생성되므로
 * 소비처에서 `text-[${SUB}]` 같은 템플릿 리터럴을 만들지 마라 — 색이 조용히 사라진다.
 */
/** 페이지 바탕 */
export const PAGE = "bg-[#eef2f7] text-[#18202b]";
/** 페이지 타이틀 바 44px — 카드 상단 2px CI 액센트(역할①). CARD 와 flex 방향이 달라 별도로 둔다 */
export const PAGE_TITLE_BAR =
  "box-border flex h-11 shrink-0 flex-row items-center gap-3 rounded border border-[#78838f] border-t-2 border-t-[#008D62] bg-white px-3 shadow-[0_1px_2px_rgba(24,32,43,0.06)]";
/** 라인 카드 — 96px 터치 타깃. 색이 아니라 크기와 텍스트로 구분한다(목업 주석) */
export const LINE_CARD =
  "box-border flex h-24 items-center gap-3 rounded border border-[#78838f] bg-white px-4 no-underline hover:bg-[#eef2f5] active:brightness-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18202b]";
/** 라인코드 칩 54x34 */
export const LINE_CODE =
  "box-border inline-flex h-[34px] w-[54px] shrink-0 items-center justify-center rounded-[3px] border border-[#78838f] bg-white text-[15px] font-bold leading-none text-[#18202b]";
/** 라인명 — T5(17px) */
export const LINE_NAME =
  "truncate text-[17px] font-bold leading-[1.25] tracking-[-0.01em] text-[#18202b]";
/** 경로 — T1 보조 텍스트, 등폭 */
export const LINE_PATH =
  "truncate font-mono text-[11px] font-semibold leading-[1.4] text-[#5c6675]";
/** 사업장 배지 28px — 배경은 HEADER_BG(#eef2f5) 재사용.
 *  목업은 #f5f7fa 였으나 새 hex 를 늘리지 않고, 의미가 같은 기존 토큰을 쓴다
 *  (CTL_LOCK 과 동일 배경 = "이 값은 라인에 고정돼 있다"). */
export const LINE_FACT =
  "box-border ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded-[3px] border border-[#78838f] bg-[#eef2f5] px-2 text-[11px] font-semibold whitespace-nowrap text-[#18202b]";
/** 이동 CTA 원형 28px — 역할④ 주요 버튼 채움(카드마다 반복되지만 역할은 1개) */
export const LINE_GO =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#006546] text-white";

export const TH =
  "sticky top-0 z-10 h-8 box-border border-b-2 border-[#78838f] bg-[#eef2f5] px-2 text-center text-[12px] font-bold leading-[1.2] text-[#46505e]";
export const TD_BASE = "box-border border-b border-[#78838f] px-2 leading-[1.2] align-middle";

export const CTL =
  "h-10 box-border flex items-center border border-[#78838f] rounded-[3px] bg-white px-2 text-[13px] leading-[1.4] text-[#18202b]";
export const CTL_LOCK = "bg-[#eef2f5] font-bold gap-1";
export const CTL_PLACEHOLDER = "text-[#5c6675]";
export const FIELD_LABEL = `${TYPE.T1} text-[#5c6675]`;

/** 주요 필터 버튼 채움(역할④) — "전체 작업구역 조회" 1개만 */
export const BTN_PRIMARY_FILTER =
  "h-10 box-border inline-flex items-center gap-1 rounded-[3px] border border-[#006546] bg-[#006546] px-3 text-[15px] font-bold text-white whitespace-nowrap";

export const BTN_BASE =
  "box-border inline-flex items-center justify-center rounded border border-[#78838f] bg-white font-bold text-[#18202b] whitespace-nowrap disabled:opacity-50";
export const BTN_PRIMARY_ACTION = "border-2 border-[#18202b]";

/* ---------- 침강 표면 (KSDS --ks-surface-3) ---------- */
/** 비활성 탭·disabled 입력 배경 */
export const SURFACE_SUNK = "#e4e9f0";

/* ---------- 가상지시 실적등록(/pop/virt-work-entry) 공유 ---------- */
/** BTN_BASE 에 얹는 hover/누름 피드백. BTN_BASE 자체는 라인 5종이 쓰므로 건드리지 않는다 */
export const BTN_HOVER = "hover:bg-[#eef2f5] active:translate-y-px disabled:hover:bg-white";
/* ---------- 색 프리미티브 — 소비처가 hex 를 타이핑하지 않게 하는 최소 단위(KSDS §7 G1) ---------- */
export const TEXT_INK = "text-[#18202b]";
export const TEXT_SUB = "text-[#5c6675]";
export const TEXT_INFO = "text-[#1e5fa8]";
export const TEXT_SUCCESS = "text-[#1a7a4a]";
export const TEXT_AMBER = "text-[#8a5a00]";
export const BORDER_CLS = "border-[#78838f]";
/** 상태 배지 — 성공/중립 */
export const BADGE_SUCCESS =
  "inline-block rounded-[3px] border border-[#1a7a4a] bg-[#e7f4ed] px-1.5 py-0.5 text-[11px] font-bold text-[#1a7a4a]";
export const BADGE_NEUTRAL =
  "inline-block w-fit rounded-[3px] border border-[#78838f] bg-[#eef2f5] px-1.5 py-0.5 text-[11px] font-bold text-[#5c6675]";

/** 흰 목록/미리보기 패널 */
export const PANEL = "overflow-auto rounded-[3px] border border-[#78838f] bg-white";
/** 입력 disabled 배경(침강 표면) */
export const INPUT_DISABLED = "disabled:bg-[#e4e9f0]";
/** 오류 알림 박스 */
export const ALERT_ERROR =
  "whitespace-pre-line rounded-[3px] border border-[#b3261e] bg-[#fbeeed] p-2 text-[13px] font-bold text-[#b3261e]";

/** 표 행번호 셀 — 헤더와 같은 바탕 */
export const TD_ROWNUM =
  "box-border border-b border-[#78838f] bg-[#eef2f5] px-2 text-center text-[11px] font-semibold leading-[1.4] text-[#5c6675]";
/** 클릭 가능한 목록 셀 */
export const TD_PICK = "box-border border-b border-[#78838f] bg-white cursor-pointer hover:bg-[#eef2f5]";

/** 상단 툴바(사업부 콤보 등) */
export const TOOLBAR =
  "flex shrink-0 flex-wrap items-center gap-2 rounded border border-[#78838f] bg-white px-2 py-1.5";
/** 툴바 라벨 */
export const TOOLBAR_LABEL = "text-[13px] font-bold leading-[1.2] text-[#18202b]";
/** 로딩 실패 등 오류 문구 */
export const TEXT_ERROR = "text-[12px] leading-[1.4] text-[#b3261e]";
/** 빈 목록 문구 (클래스형). EMPTY_TEXT 와 같은 값이다 */
export const TEXT_EMPTY = "text-[12px] leading-[1.4] text-[#5c6675]";

/** 탭 — 선택 탭이 아래 패널과 이어지도록 border-b 를 없앤다 */
export const TAB_BASE =
  "box-border border border-b-0 border-[#78838f] rounded-t px-4 py-1.5 text-[13px] font-bold";
export const TAB_ON = "bg-white text-[#12325e]";
export const TAB_OFF = "bg-[#e4e9f0] text-[#5c6675] hover:bg-[#eef2f5]";

/** 모달 셸 — 다이얼로그는 흰 표면(KSDS --ks-surface) + 상단 2px CI(역할①) */
export const MODAL_SHELL =
  "box-border flex flex-col rounded border border-[#78838f] border-t-2 border-t-[#008D62] bg-white shadow-[0_8px_24px_rgba(24,32,43,0.18)]";
/** 모달 헤더 44px — 남색 채움 대신 흰 바탕 + 밑줄. 제목은 TYPE.T4 */
export const MODAL_HEADER =
  "flex h-11 shrink-0 items-center gap-2 box-border border-b border-[#78838f] px-3";
/** 모달 본문 — 흰 컨트롤이 올라앉는 컨테이너라 페이지와 같은 바탕 */
export const MODAL_BODY = "min-h-0 flex-1 overflow-auto bg-[#eef2f7] p-3";
/** 모달 푸터 */
export const MODAL_FOOTER =
  "flex shrink-0 items-center justify-center gap-2 border-t border-[#78838f] bg-white px-3 py-2";
/** 모달 닫기(X) 28px */
export const MODAL_CLOSE =
  "ml-auto box-border inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border border-[#78838f] bg-white text-[13px] font-bold text-[#18202b] hover:bg-[#eef2f5]";
/**
 * 목록(비표) 행 선택 — 표의 zonePlanRowStyle 과 같은 규약을 클래스로 제공한다.
 * ⛔ ERP 선택색(#FFC4A5)을 배경으로 쓰면 대비 1.42 로 선택 행이 식별되지 않는다(R4 Critical C-1).
 *    색조는 유지하고 명도만 낮춘 #7a3c0c 인셋 바(7.83)로 표시한다 — 배경 치환 금지(KSDS §4.2①).
 */
export const LIST_ROW_SELECTED =
  "bg-[#FFF4EC] font-bold shadow-[inset_4px_0_0_#7a3c0c]";
export const LIST_ROW = "bg-white hover:bg-[#eef2f5]";

export const CHIP_BASE =
  "inline-flex items-center justify-center h-[22px] px-2 rounded-full text-[13px] font-bold text-black whitespace-nowrap border border-[#46505e]";
export const CHIPFLAG_BASE =
  "inline-flex items-center justify-center min-w-[22px] h-5 px-1 rounded text-[11px] font-bold text-black";

export const RESIZE_HANDLE =
  "absolute right-[-1px] top-[5px] h-[calc(100%-10px)] w-[3px] cursor-col-resize select-none border-x border-[#9aa3ae]";

export const QTY_INPUT =
  "h-6 box-border w-11 rounded-[3px] border border-[#78838f] bg-white px-1 text-right text-[13px] leading-[1.2] text-[#18202b] outline-none focus:bg-[#fffbe6]";

/* ---------- 동적 스타일(선택·상태 — 데이터 의존이라 인라인 style로 적용) ---------- */

/** 작업구역·생산계획(SS1/SS6) 선택 행 — 인셋 4px + 옅은 배경 */
export function zonePlanRowStyle(selected: boolean): CSSProperties {
  return selected
    ? { backgroundColor: SELECT_ZONE_PLAN_BG, boxShadow: `inset 4px 0 0 ${SELECT_ZONE_PLAN}` }
    : {};
}

/** 공정(SS3) 선택 행 — 인셋 4px + 옅은 배경 */
export function procRowStyle(selected: boolean): CSSProperties {
  return selected
    ? { backgroundColor: SELECT_PROC_BG, boxShadow: `inset 4px 0 0 ${SELECT_PROC}` }
    : {};
}

/** 작업자 선택(SS2) / 투입 작업자(SS5) 선택 행 — CI 인셋 3px + 옅은 배경(역할③) */
export function workerRowStyle(selected: boolean): CSSProperties {
  return selected ? { backgroundColor: SELECT_WORKER_BG, boxShadow: `inset 3px 0 0 ${CI}` } : {};
}

/**
 * 상태 칩 배경색 — colors.ts의 매핑 함수(planRowColor/procStatusCellColor)가 돌려주는 bg만 쓰고,
 * 글자색은 항상 검정 고정한다. 대비 실측 결과 완료(#7187EA)·공정이상(#F61D52) 배경은 흰 글자가
 * 3.30으로 미달이라 이 디자인에서는 전 상태 공통으로 검정을 채택했다(R3-Line.dc.html 대비 검증 참고).
 */
export function chipStyle(bg: string): CSSProperties {
  return { backgroundColor: bg, color: "#000000" };
}

/* ---------- 결함2 재판정 (SP가 '중단'을 '공정이상'으로 승격하는 문제) ----------
 * 실제 로직·근거 주석은 ../_lib/planStatus.ts 로 옮겼다(2026-09-06 — 통합 페이지
 * _components/grids.tsx의 PlanGrid/ProcGrid도 같은 재판정을 써야 해서 공용 모듈로 승격).
 * 여기서는 라인 전용 페이지(lineGrids.tsx)가 기존 import 경로(./lineTheme)를 그대로 쓸 수
 * 있도록 재노출(re-export)만 한다 — 중복 정의 금지, 라인 페이지 동작은 그대로다.
 */
export { resolvePlanStatus, procStatusColorLine } from "../_lib/planStatus";

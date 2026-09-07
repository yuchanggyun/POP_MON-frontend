// CP 붐제관 외주 페이지 — 응답 행 타입
//
// virt-work-entry/_lib/types.ts 의 사본이되 **외주에 없는 것은 뺐다**:
//   · WorkerPairRow — 작업자 선택 다이얼로그가 없다(서버가 슬롯을 배정한다)
//   · FactUnitRow   — 사업부는 서버가 CP 로 고정한다
//   · MapCandidateRow — 매핑을 하지 않는다
//
// 사본을 만든 이유: 원본은 주석에 다른 API 경로 리터럴을 갖고 있어
// 경로 격리 검사(설계 §6.1 증명 A)에 걸린다. 타입 몇 줄 복제가 검사에 예외를 내는 것보다 싸다.

export interface VirtOrderRow {
  VirtOrderSeq: number;
  VirtOrderNo: string;
  FactUnit: number;
  ModelSeq: number;
  ModelName: string;
  SerialNo: string | null;
  TemplateSeq: number;
  PlannedQty: number | null;
  SrtDate: string | null;
  EndDate: string | null;
  Status: number;
  Remark: string | null;
  WorkCnt: number;
  LastWorkDate: string | null;
  MappedProdPlanSeq: number | null;
  MappedDateTime: string | null;
  /** 이 화면 구역의 전개 공정 수 */
  ZoneTotal?: number;
  /** 그중 실적행이 생긴 수 */
  ZoneWithWork?: number;
  /** 그중 EndYN='1' 인 수 */
  ZoneDoneCnt?: number;
  /** 이 페이지 구역 전체가 끝났는가(1/0) */
  ZoneDone?: number;
  /** 구역별 현황 — 완료 체크를 구역마다 그린다(담당이 공정별로 다르다) */
  Zones?: {
    ProcLocSeq: number;
    ProcName: string;
    Total: number;
    WithWork: number;
    DoneCnt: number;
    Done: number;
  }[];
  /** 그 호기의 붐 단수 — **계획에서** 온다. 계획이 없으면 null */
  BoomSteps?: number | null;
}

/**
 * 기종별 단수 **분포** 한 줄.
 *
 * 단수는 기종 속성이 아니다 — 같은 기종이라도 호기마다 다르다. 하나로 뭉치면
 * 「이 기종은 5단」이라는 거짓이 되므로 최소~최대로 본다.
 */
export interface ModelStepRow {
  ModelSeq: number;
  ModelName: string;
  MinStep: number;
  MaxStep: number;
  /** 이 기종의 호기(가상지시) 수 */
  Units: number;
  /** 호기마다 같은 단수인가(1/0) */
  IsUniform: number;
}

export interface VirtProcRow {
  VirtProcSerl: number;
  TemplatProcNo: string;
  ProcTypeSeq: number;
  ProcTypeProcNo: string;
  ProcSeq: number;
  ProcName: string;
  ProcLocSeq: number;
  VirtWorkSeq: number | null;
  WorkStatus: number | null;
  WorkingSTDate: string | null;
  WorkingSTTime: string | null;
  WorkingENDDate: string | null;
  WorkingENDTime: string | null;
  EndYN: string | null;
  ToTWorkerCNT: number | null;
  ActualQty: number | null;
}

export interface VirtWorkerRow {
  WorkSerl: number;
  EmpSeq: number;
  EmpSerl: number;
  EmpName: string;
  DeptSeq: number | null;
  WorkingDate: string | null;
  WorkingHourFr: string | null;
  WorkingHourTo: string | null;
  TotalWorkingHour: string | null;
  WorkStatus: number | null;
  ActualQty: number | null;
  ProcErrorYN: string | null;
}

/**
 * 진행상태 코드 — `_TDAUMinor` MajorSeq=2000278 전수
 * 측정: ERP-DB-MAIN / EVDM · 2026-09-07 09:34 · READ-ONLY
 *
 * ⚠ 번호 순서가 상태 순서가 아니다 — 002 는 완료가 아니라 **작업중단**이고 완료는 **004**다.
 *   실테이블 실사용: 완료 7,804 · 중단 3,209 · 자동종료 526 · 작업중 26 · 비가동 11 (+코드 0 이 33건)
 */
export const WORK_STATUS = {
  RUNNING: 2000278001, // 작업중
  STOPPED: 2000278002, // 작업중단
  AUTO_END: 2000278003, // 자동종료
  DONE: 2000278004, // 작업완료
  IDLE: 2000278005, // 비가동
} as const;

export const WORK_STATUS_LABEL: Record<number, string> = {
  [WORK_STATUS.RUNNING]: '작업중',
  [WORK_STATUS.STOPPED]: '작업중단',
  [WORK_STATUS.AUTO_END]: '자동종료',
  [WORK_STATUS.DONE]: '작업완료',
  [WORK_STATUS.IDLE]: '비가동',
};

/** 진행현황 행 — 붐제관 7구역 전체(읽기 전용) */
export interface StatusRow {
  VirtOrderSeq: number;
  VirtOrderNo: string;
  ModelSeq: number;
  ModelName: string;
  SerialNo: string | null;
  ProcLocSeq: number;
  ProcSeq: number;
  ProcName: string;
  ProcTypeSeq: number;
  TemplatProcNo: string;
  /**
   * 구역 안 순번 — 1~6 이 곧 **단**, 그보다 크면 검사 공정이다.
   * 원본이 `nvarchar` 라 숫자가 아닐 수 있다 — 그때는 null 이고 「검사」로 모은다.
   */
  ProcTypeProcNo: number | null;
  WorkStatus: number | null;
  /** 계획 시작·종료 — 계획행에 있다. 실적이 없어도 항상 있다 */
  PlanSrtDate: string | null;
  PlanEndDate: string | null;
  /** 실적 시작·종료 — 실적행이 있어야 있다 */
  WorkingSTDate: string | null;
  WorkingENDDate: string | null;
  /** 완료 체크 — 진행상태와 별개 축 */
  EndYN: string | null;
}

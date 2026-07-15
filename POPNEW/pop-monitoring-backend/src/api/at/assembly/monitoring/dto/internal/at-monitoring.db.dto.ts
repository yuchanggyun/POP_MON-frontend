type ProcIndex =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16;

type ProcKey = `PROC_${ProcIndex}`;

/**
 * evdm_TPDPOPDailyWorkProcDailyWorkingQueryAt /
 * evdm_TPDPOPLiveWorkStatusQueryAT (FactUnit=4) raw row.
 * 실측 기준 PROC_1~PROC_6 반환 (PROC_5=행번호, PROC_6=NULL) —
 * 공정 증가 대비 PROC_16까지 허용.
 */
export type AtGridRowDbDto = Partial<Record<ProcKey, string | null>>;

/** EVDM_SPDCodeHelpPOPWorkLocation raw row (실측 2026-07-06) */
export type AtLocationDbDto = {
  ProcLocSeq: number;
  ProcLocName: string;
};

/**
 * evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery (FactUnit=4 분기) raw row.
 * 실측: PlannedQty=OrderQty, ActualQty=공정별 실적합 MIN(완성 단위수),
 * WorkStatusName=해당 ProcLocSeq 내 공정 종합상태.
 */
export type AtPlanRowDbDto = {
  FactUnit: number;
  ProdPlanSeq: number;
  ProdPlanNo: string;
  ModelSeq: number;
  ModelName: string | null;
  SerialNo: string | null;
  PoPProcSeq: number;
  ProcLocSeq: number;
  TemplateSeq: number | null;
  ItemSeq: number | null;
  ItemNo: string | null;
  ItemName: string | null;
  PlannedQty: number | null;
  ActualQty: number | null;
  WorkStatusName: string | null;
};

/**
 * evdm_SPDPOPDailyWorkerHistoryQueryBoard raw row (실측 2026-07-06).
 * 개인 작업일지(evdm_TPDIndivisualDailyPOPWork) 기반 — 작업자×세션 단위.
 * WorkingHourFr/To는 SP가 'HH:mm'으로 포맷해 반환(nchar 패딩 잔존, trim 필요),
 * 진행중 세션은 WorkingHourTo가 NULL/공백. WorkStatus: 2000278001=작업중,
 * 2000278004=종료. 필요한 컬럼만 선언 (그 외 컬럼은 매핑에서 무시).
 */
export type AtWorkTimeDbDto = {
  WorkSeq: number;
  EmpSeq: number | null;
  EmpName: string | null;
  WorkingDate: string | null;
  WorkingHourFr: string | null;
  WorkingHourTo: string | null;
  TotalWorkingHour: string | null;
  ProcTypeSeq: number | null;
  ProcTypeName: string | null;
  ProcSeq: number | null;
  ProcName: string | null;
  ProdPlanSeq: number | null;
  ProdPlanNo: string | null;
  WorkStatus: number | null;
};

/**
 * 플랜별 마지막 POP 작업활동일 (EVDM_TPDPOPDailyWork 직접 집계 —
 * 작업 시작/종료일 중 최댓값, yyyymmdd). 이월 fossil 판정 기준일 원천.
 */
export type AtPlanActivityDbDto = {
  ProdPlanSeq: number;
  LastActivityDate: string | null;
};

/**
 * 공정별 표준공수(분) — EVDM_TPDPOPProcTypeItem StdWorkTime×TimeUnit 환산 합.
 * 납기 리스크 v2 표준 대비 배수 원천 (2026-07-15).
 */
export type AtStdWorkMinutesDbDto = {
  ProcTypeSeq: number;
  ProcSeq: number;
  StdMinutes: number | null;
};

/**
 * evdm_SPDPOPDailyWorkProcQuery_AT raw row (실측 2026-07-06).
 * PlannedQty=B.ProdQty(계획수량), CompletedQty=SUM(Worker.ActualQty)(완성수량),
 * ActualQty는 SP에서 0 하드코딩 — 실적수량은 플랜 레벨 ActualQty를 사용할 것.
 * WorkStatusName: 작업중/부분진행/전체완료/완료/중단/자동종료/공정이상/미진행.
 */
export type AtProcRowDbDto = {
  FactUnit: number;
  ProdPlanSeq: number;
  ProdPlanNo: string;
  ModelSeq: number;
  ModelName: string | null;
  SerialNo: string | null;
  PoPProcSeq: number;
  ProcTypeProcNo: string | null;
  ProcTypeSeq: number | null;
  ProcTypeName: string | null;
  ProcSeq: number | null;
  ProcLocSeq: number | null;
  ProcName: string | null;
  WorkSeq: number | null;
  WorkStatus: number | null;
  WorkStatusName: string | null;
  ProcErrorYN: string | null;
  WorkingSTDate: string | null;
  WorkingENDDate: string | null;
  StartDate: string | null;
  TotalWorkingHour: string | null;
  PlannedQty: number | null;
  ActualQty: number | null;
  CompletedQty: number | null;
};

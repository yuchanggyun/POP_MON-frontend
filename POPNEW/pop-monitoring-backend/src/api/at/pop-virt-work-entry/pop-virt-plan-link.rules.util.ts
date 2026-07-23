// 계약 권위: docs/pop-virt-plan-link/2026-07-22-mps-chain-recon.md §B/§C/§D
// 이 파일은 순수함수만 담는다 — DB 접근/서비스 호출 없음(§B/§C/§D 계약을 코드 상수로 인코딩).

// recon §B.4 / §D.4: WorkingTag 도메인 'A'(추가)/'U'(수정)/'D'(삭제).
// 가상지시→계획 원클릭 생성 체인은 항상 신규 추가이므로 'A' 고정.
const WORKING_TAG_ADD = 'A';

// recon §B.4: Status 도메인 0(정상)/1(Check가 반려 마킹). Save의 WHERE 절(WorkingTag='A' AND Status=0)
// 조건을 충족해야 하므로 최초 페이로드는 항상 0.
const STATUS_INITIAL = 0;

/**
 * buildMpsCheckRow 입력 — recon §B/§C에서 페이로드가 실제로 결정하는 필드만 한정.
 * 그 외 컬럼(SMSource/WorkcenterSeq/SourceSeq/SourceSerl/BOMRev/ProcRev/UnitSeq/ProdDeptSeq 등)은
 * Check/Save SP 자신이 리터럴 고정 또는 조인 유도하므로(§B.4, §C.1) 여기서 다루지 않는다.
 */
export interface PlanLinkInput {
  factUnit: number;
  itemSeq: number;
  prodQty: number;
  srtDate: string;
  endDate: string;
  remark?: string;
}

/**
 * Check(DataBlock1, ServiceSeq=5295) 입력 행 1건 빌드.
 * recon §B.3 스키마(70개 업무컬럼 중 PlanLinkInput으로 결정 가능한 것만 채움).
 *
 * - ProdPlanSrtDate: recon §C.1(6) — Save는 사용하지 않지만 Check 계약 컬럼이므로 참고용 전달.
 * - ProdPlanEndDate: recon §C.1(6)/§B.4 — Save가 실테이블 SrtDate·EndDate 둘 다 이 컬럼 하나로 세팅.
 * - Remark: recon §C.2 — 실테이블 NOT NULL이므로 미지정 시 빈 문자열로 채운다(발명값 아님, NULL 회피용 안전 기본값).
 * - ProdPlanNo: '' 센티널 필수 — Check의 법인별 채번 커서가 `AND ProdPlanNo = ''`로
 *   행을 고른다(.206 T5 라이브 실측: 필드 생략=NULL이면 채번 미발화 → Save NULL INSERT 크래시).
 */
export function buildMpsCheckRow(
  input: PlanLinkInput,
): Record<string, unknown> {
  return {
    WorkingTag: WORKING_TAG_ADD,
    Status: STATUS_INITIAL,
    FactUnit: input.factUnit,
    ItemSeq: input.itemSeq,
    ProdPlanQty: input.prodQty,
    ProdPlanSrtDate: input.srtDate,
    ProdPlanEndDate: input.endDate,
    ProdPlanNo: '',
    Remark: input.remark ?? '',
  };
}

/** derivePlanDates 실적 항목 — 가상 실적(WorkEntry) 1건의 시작/종료일. */
export interface PlanDateWork {
  WorkingSTDate: string | null;
  WorkingENDDate: string | null;
}

export interface PlanDateVirt {
  works: PlanDateWork[];
  srtDate: string | null;
  endDate: string | null;
}

/**
 * 계획 기간 유도 — 우선순위: 실적 min(STDate)~max(ENDDate) → 가상 예정기간(virt.srtDate~endDate) → today.
 * (문자열 YYYYMMDD는 사전식 비교가 날짜 순서와 동일하므로 문자열 비교로 min/max 산출.)
 */
export function derivePlanDates(
  virt: PlanDateVirt,
  today: string,
): { srtDate: string; endDate: string } {
  const stDates = virt.works
    .map((w) => w.WorkingSTDate)
    .filter((d): d is string => !!d);
  const enDates = virt.works
    .map((w) => w.WorkingENDDate)
    .filter((d): d is string => !!d);

  if (stDates.length > 0) {
    const srtDate = stDates.reduce((min, d) => (d < min ? d : min));
    const maxStDate = stDates.reduce((max, d) => (d > max ? d : max));
    const endDate =
      enDates.length > 0
        ? enDates.reduce((max, d) => (d > max ? d : max))
        : maxStDate;
    return { srtDate, endDate };
  }

  if (virt.srtDate && virt.endDate) {
    return { srtDate: virt.srtDate, endDate: virt.endDate };
  }

  return { srtDate: today, endDate: today };
}

/**
 * link-execute 서버 경계 검증 — YYYYMMDD 구조는 DTO @Matches가 이미 통과시키지만
 * (a)실존 캘린더 날짜(20261399·20260230 거부)와 (b)종료일≥시작일 순서는 DTO로 표현 불가하므로
 * 서버에서 별도 차단한다(UI 우회 직접호출 방어 — golden #6 경계검증). 반환: 오류메시지 or null.
 */
export function validatePlanDates(
  srtDate: string,
  endDate: string,
): string | null {
  const parse = (s: string): boolean => {
    if (!/^\d{8}$/.test(s)) return false;
    const y = Number(s.slice(0, 4));
    const m = Number(s.slice(4, 6));
    const d = Number(s.slice(6, 8));
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    // 로컬 Date 왕복 대조로 말일 초과(2월 30일 등) 거부
    const dt = new Date(y, m - 1, d);
    return (
      dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
    );
  };
  if (!parse(srtDate)) return '시작일이 올바른 날짜가 아닙니다 (YYYYMMDD).';
  if (!parse(endDate)) return '종료일이 올바른 날짜가 아닙니다 (YYYYMMDD).';
  // 유효 YYYYMMDD는 사전식 비교가 날짜 순서와 동일.
  if (endDate < srtDate) return '종료일은 시작일 이후여야 합니다.';
  return null;
}

/**
 * buildPopPlanRows 공통 헤더 — recon §D.3 DataBlock2 스키마 중 전개행 전체에 공통인 필드.
 */
export interface PopPlanHeader {
  itemClassSeq: number | null;
  modelSeq: number;
  serialNo: string | null;
  templateSeq: number;
  /** 계획기간 — 공정별 SrtDate/EndDate 기본값(.206 T5 실측: SS6가 SrtDate로 기간 필터, NULL=영구 미표시) */
  srtDate: string;
  endDate: string;
}

/**
 * POP ProcPlanSave(DataBlock2, ServiceSeq=2003109) 'A'(추가) 행들 빌드.
 * VirtPlanProc 전개본(procs) 1건당 행 1건 — PoPProcSerl은 VirtProcSerl을 그대로 승계(브리프).
 *
 * recon §D.4 INSERT 목록 중 CompanySeq/LastUserSeq/LastDateTime은 Save SP가 @파라미터/GETDATE()로
 * 직접 채우고(§D.4 SELECT 원문 리터럴), WorkOrderSeq/WorkOrderSerl은 Save가 항상 NULL로 하드코딩하므로
 * (§D.4 결정적 사실 1) 이 페이로드 빌더에서 다루지 않는다.
 */
export function buildPopPlanRows(
  popProcSeq: number,
  prodPlanSeq: number,
  header: PopPlanHeader,
  procs: Record<string, unknown>[],
): Record<string, unknown>[] {
  return procs.map((proc) => ({
    WorkingTag: WORKING_TAG_ADD,
    Status: STATUS_INITIAL,
    // recon §D.4(2): PoPProcSeq는 Check가 채번한 값을 페이로드 그대로 전달(Save는 채번하지 않음) — 전개행 공통.
    PoPProcSeq: popProcSeq,
    // 브리프: PoPProcSerl=VirtProcSerl 승계.
    PoPProcSerl: proc['VirtProcSerl'],
    ProdPlanSeq: prodPlanSeq,
    ItemClassSeq: header.itemClassSeq,
    ModelSeq: header.modelSeq,
    SerialNo: header.serialNo,
    TemplateSeq: header.templateSeq,
    TemplatProcNo: proc['TemplatProcNo'] ?? null,
    // recon §D.4(3): 실테이블 NULL 허용 — 다음 공정이 없는 마지막 스텝은 null.
    TemplatToProcNo: proc['TemplatToProcNo'] ?? null,
    ProcTypeSeq: proc['ProcTypeSeq'] ?? null,
    ProcTypeProcNo: proc['ProcTypeProcNo'] ?? null,
    ProcTypeToProcNo: proc['ProcTypeToProcNo'] ?? null,
    ProcSeq: proc['ProcSeq'] ?? null,
    ProcLocSeq: proc['ProcLocSeq'] ?? null,
    // 공정별 계획일: 실작업화면 SS6가 POP행 SrtDate로 기간 필터(.206 T5 실측 —
    // NULL이면 영구 미표시). proc이 보유하면 그대로, 없으면 계획기간을 전 공정에
    // 동일 적용(공정별 세분화는 화면8 표준 편집). 시간은 NULL 허용(§D.4(3), SS6 미사용).
    SrtDate: proc['SrtDate'] ?? header.srtDate,
    SrtTime: proc['SrtTime'] ?? null,
    EndDate: proc['EndDate'] ?? header.endDate,
    EndTime: proc['EndTime'] ?? null,
  }));
}

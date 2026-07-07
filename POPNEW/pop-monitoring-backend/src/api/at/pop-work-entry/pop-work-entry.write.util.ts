import { escapeXml } from 'src/common/utils/xml.util';

/**
 * 쓰기 SP 체인 정의 — 원화면 KWF(_TCAServiceMethodKWF) 실측.
 *
 * 2003220/4 New_저장(시작/종료):   Check(146001=원본입력) → ATSave(146002=직전출력) → IndividualSave(146002)
 * 2003220/5 New_작업자개별종료(삭제/중단/시간수정): StopSave(146001) → IndividualSave(146002)
 *
 * 모든 SP는 _SCAOpenXmlToTemp(@ServiceSeq=2003221, 'DataBlock1')로 XML을 받는다.
 * 2026-07-06 .206:14233/evdm 소스 검토 완료. 사용자 승인(2026-07-06 "전체 승인") 후 활성화.
 */
export interface PopWriteStep {
  sp: string;
  input: 'original' | 'previous';
  /** _SCAOpenXmlToTemp가 DataBlock 스키마를 찾는 서비스 (기본 2003221) */
  serviceSeq?: number;
}

export const POP_WRITE_CHAINS: Record<string, readonly PopWriteStep[]> = {
  /** 시작/종료 (Btn_Start/Btn_End → 서비스 2003220 메서드 4) */
  workSave: [
    { sp: 'evdm_SPDNewPOPDailyWorkCheck', input: 'original' },
    { sp: 'evdm_SPDNewPOPDailyWorkATSave', input: 'previous' },
    { sp: 'evdm_SPDNewPOPDailyWorkIndividualSave', input: 'previous' },
  ],
  /** 실적삭제/중단(공정이상 동반)/해제/시간수정 (→ 서비스 2003220 메서드 5) */
  workerStopSave: [
    { sp: 'evdm_SPDNewPOPDailyWorkStopSave', input: 'original' },
    { sp: 'evdm_SPDNewPOPDailyWorkIndividualSave', input: 'previous' },
  ],
  /** 공정이상 등록(작업중단 미동반) — 팝업 2003747, 서비스 2003220 메서드 13 */
  procErrorSave: [
    { sp: 'evdm_SPDPOPProcErrorCheck', input: 'original' },
    { sp: 'evdm_SPDPOPProcErrorSave', input: 'previous' },
  ],
  /** 비가동(생산외) 등록 — 팝업 2003806, 서비스 2003165 메서드 1 (KWF 4단 실측) */
  downTimeSave: [
    { sp: 'evdm_SPDPOPDailyWorkAllMasterSave', input: 'original', serviceSeq: 2003138 },
    { sp: 'evdm_SPDPOPDailyWorkAllSubSave', input: 'previous', serviceSeq: 2003138 },
    { sp: 'evdm_SPDPOPDailyWorkAllPOPWorkerSave', input: 'previous', serviceSeq: 2003138 },
    { sp: 'evdm_SPDPOPDailyWorkTimeUpdate', input: 'previous', serviceSeq: 2003127 },
  ],
  /** 멀티작업 시작 — 팝업 2003759, 서비스 2003220 메서드 7 */
  multiStart: [
    { sp: 'evdm_SPDNewPOPDailyMultiWorkerStartCheck', input: 'original' },
    { sp: 'evdm_SPDNewPOPDailyMultiWorkerStartSave', input: 'previous' },
  ],
  /** 멀티작업 중단 (2003220/12) */
  multiStop: [{ sp: 'evdm_SPDNewPOPDailyMultiWorkerStopSave', input: 'original' }],
  /** 멀티작업 종료 (2003220/9) */
  multiEnd: [{ sp: 'evdm_SPDNewPOPDailyMultiWorkerEndSave', input: 'original' }],
  /** 멀티작업 실적수정 (2003221/59 직호출) */
  multiQtyUpdate: [
    { sp: 'evdm_SPDNewPOPDailyMultiWorkerActualQtyUpdate', input: 'original' },
  ],
  /** 멀티작업 그룹삭제 (2003220/11) — 물리 DELETE */
  multiDelete: [
    { sp: 'evdm_SPDNewPOPDailyMultiWorkerGroupDeleteSave', input: 'original' },
  ],
  /**
   * 공정흐름진행관리(2003810) 실적입력저장 — 서비스 2003282 메서드 3, 단일 SP.
   * 모드(A/U 일괄·Indv 토글·D 삭제)는 봉투 행의 WorkingTag/SaveType으로 구분되며
   * buildChkRows(pop-proc-flow-manage.util)가 모드 혼합을 차단한다 (스펙 §1.6 함정①).
   * 쓰기 대상: EVDM_TPDPOPProcTypeChkInfo 단 1테이블. 2026-07-07 소스 검토 완료.
   */
  procFlowChkWrite: [
    {
      sp: 'evdm_SPDPOPProcTypeInfoChkSave',
      input: 'original',
      serviceSeq: 2003282,
    },
  ],
} as const;

export type PopWriteChainKey = keyof typeof POP_WRITE_CHAINS;

/** 쓰기 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용) */
export const POP_WRITE_SP_WHITELIST = new Set<string>(
  Object.values(POP_WRITE_CHAINS).flatMap((chain) => chain.map((s) => s.sp)),
);

/** 쓰기 서비스 컨텍스트 기본값 — 데이터 서비스 2003221 (DataBlock1 스키마 소유자) */
export const POP_WRITE_SERVICE_SEQ = 2003221;

/**
 * DataBlock1 행 직렬화. _SCAOpenXmlToTemp의 CommonHeader
 * (WorkingTag, IDX_NO, DataSeq, Selected, Status, Result, ROW_IDX)를 행마다 채운다.
 * null/undefined 값은 요소 생략(NULL 매핑).
 */
export function buildWriteEnvelope(rows: Record<string, unknown>[]): string {
  const blocks = rows.map((row, i) => {
    const merged: Record<string, unknown> = {
      WorkingTag: 'A',
      IDX_NO: i + 1,
      DataSeq: i + 1,
      Selected: 1,
      Status: 0,
      Result: '',
      ROW_IDX: i,
      ...row,
    };
    const inner = Object.entries(merged)
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([k, v]) => `<${k}>${escapeXml(v as string | number)}</${k}>`)
      .join('');
    return `<DataBlock1>${inner}</DataBlock1>`;
  });
  return `<ROOT>${blocks.join('')}</ROOT>`;
}

/** SP 결과 행(모든 DataBlock1 컬럼)을 다음 SP 입력 행으로 변환 — Date/Decimal 문자열화 */
export function recordsToRows(
  records: Record<string, unknown>[],
): Record<string, unknown>[] {
  return records.map((r) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) {
      if (v === null || v === undefined) continue;
      if (v instanceof Date) {
        // NVARCHAR(8) 일자 규격 — 로컬 기준 YYYYMMDD
        const y = v.getFullYear();
        const m = String(v.getMonth() + 1).padStart(2, '0');
        const d = String(v.getDate()).padStart(2, '0');
        out[k] = `${y}${m}${d}`;
      } else if (typeof v === 'number' || typeof v === 'string') {
        out[k] = v;
      } else {
        out[k] = String(v);
      }
    }
    return out;
  });
}

export interface PopWriteResultRow {
  Status: number | null;
  Result: string | null;
  [key: string]: unknown;
}

/** Status != 0 행 존재 여부 (실패 판정) */
export function hasErrorRows(rows: PopWriteResultRow[]): boolean {
  return rows.some((r) => Number(r.Status ?? 0) !== 0);
}

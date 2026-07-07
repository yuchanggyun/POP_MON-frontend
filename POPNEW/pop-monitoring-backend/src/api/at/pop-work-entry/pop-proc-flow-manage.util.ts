/**
 * POP 공정흐름진행관리(PgmSeq 2003810) — 실적입력 쓰기 봉투 행 생성.
 * 스펙: docs/superpowers/specs/2026-07-07-pop-proc-flow-manage-web-design.md §1.6
 *
 * 저장 SP evdm_SPDPOPProcTypeInfoChkSave의 3모드를 모드 인자에서 유도해
 * WorkingTag/SaveType 혼합 전송을 구조적으로 차단한다.
 * ⚠ SP의 DELETE 블록에는 WorkingTag='D' 필터가 없다(함정①) —
 *   delete 모드 봉투에 D행만 담는 것이 이 함수의 존재 이유다.
 * 반환 행은 buildWriteEnvelope(write.util)에 그대로 투입한다
 * (WorkingTag를 행에 명시하므로 기본값 'A'를 덮어쓴다).
 */
export type ChkMode = 'save' | 'toggle' | 'delete';

export interface ChkRowInput {
  prodPlanSeq: number;
  templateSeq: number;
  procTypeSeq: number;
  modelSeq: number;
  serialNo: string;
  workingIssue: string | null;
  remark: string | null;
  /** 'YYYYMMDD' | '' | null — 토글 시 원행 값을 그대로 재전송(함정②: SP가 항상 전송값 저장) */
  completeDate: string | null;
  completeYN: '0' | '1';
}

const MODE_TAGS: Record<ChkMode, { workingTag: string; saveType: string }> = {
  save: { workingTag: 'A', saveType: '' }, // SP가 기존행 존재여부로 A/U 자동 재판정
  toggle: { workingTag: 'U', saveType: 'Indv' }, // CompleteYN = 1-CompleteYN 토글
  delete: { workingTag: 'D', saveType: '' }, // 키 매칭 행 물리 DELETE
};

export function buildChkRows(
  mode: ChkMode,
  rows: ChkRowInput[],
): Record<string, unknown>[] {
  if (rows.length === 0) throw new Error('저장할 행이 없습니다.');
  if (mode === 'toggle' && rows.length !== 1) {
    throw new Error('완료/해제 토글은 단일 행만 허용됩니다.');
  }
  const { workingTag, saveType } = MODE_TAGS[mode];

  return rows.map((r) => {
    if (!Number.isInteger(r.prodPlanSeq) || r.prodPlanSeq <= 0) {
      throw new Error(`ProdPlanSeq가 유효하지 않습니다: ${r.prodPlanSeq}`);
    }
    if (!Number.isInteger(r.templateSeq) || r.templateSeq < 0) {
      throw new Error(`TemplateSeq가 유효하지 않습니다: ${r.templateSeq}`);
    }
    if (!Number.isInteger(r.procTypeSeq) || r.procTypeSeq <= 0) {
      throw new Error(`ProcTypeSeq가 유효하지 않습니다: ${r.procTypeSeq}`);
    }
    if (r.completeYN !== '0' && r.completeYN !== '1') {
      throw new Error(`CompleteYN은 '0'/'1'만 허용됩니다: ${String(r.completeYN)}`);
    }
    const completeDate = (r.completeDate ?? '').trim();
    if (completeDate !== '' && !/^\d{8}$/.test(completeDate)) {
      throw new Error(`CompleteDate는 YYYYMMDD 8자리여야 합니다: ${completeDate}`);
    }
    return {
      WorkingTag: workingTag,
      SaveType: saveType,
      ProdPlanSeq: r.prodPlanSeq,
      TemplateSeq: r.templateSeq,
      ProcTypeSeq: r.procTypeSeq,
      ModelSeq: r.modelSeq,
      SerialNo: r.serialNo,
      WorkingIssue: r.workingIssue ?? '',
      Remark: r.remark ?? '',
      CompleteDate: completeDate,
      CompleteYN: r.completeYN,
    };
  });
}

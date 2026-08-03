import { BadRequestException } from '@nestjs/common';
/** 일괄저장(A)/일괄삭제(D) — DataBlock1(SSNew 선택행). 같은 KWF 체인(AllCheck→AllSave), WorkingTag로 갈림.
 *  A: 서버 생성형(템플릿 fan-out). 기존계획 행은 AllSave에 U 브랜치가 없어 조용히 무시됨 → 400으로 명시화(결정 #3).
 *  D: 계획 전체 물리삭제. 실적 존재 시 AllCheck가 Status 1044 세팅 → execWriteChain 롤백(서버가드는 그대로 신뢰). */
export interface BatchRow extends Record<string, unknown> {
  WorkingTag: 'A' | 'D';
  CompanySeq: number; PoPProcSeq: number; ProdPlanSeq: number; TemplateSeq: number; ProcSrtDate: string;
}
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const text = (v: unknown): string => (v == null ? '' : String(v as string | number));
const DATE8 = /^\d{8}$/;

export function validateBatchRows(input: unknown, mode: 'A' | 'D'): BatchRow[] {
  if (!Array.isArray(input)) throw new BadRequestException('rows: 배열');
  return (input as Record<string, unknown>[]).map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const poPProcSeq = num(r.PoPProcSeq);
    const prodPlanSeq = num(r.ProdPlanSeq);
    if (prodPlanSeq <= 0) throw new BadRequestException(`rows[${i}].ProdPlanSeq: >0`);
    if (mode === 'A') {
      if (poPProcSeq > 0) throw new BadRequestException(
        `rows[${i}]: 기존 계획 행은 일괄저장 대상이 아닙니다(원본도 무시함) — 개별저장(U)을 쓰세요`);
      if (num(r.TemplateSeq) <= 0) throw new BadRequestException(`rows[${i}].TemplateSeq: 템플릿을 선택하세요`);
      if (!DATE8.test(text(r.ProcSrtDate))) throw new BadRequestException(`rows[${i}].ProcSrtDate: YYYYMMDD`);
    } else if (poPProcSeq <= 0) {
      throw new BadRequestException(`rows[${i}]: 미저장 계획은 삭제 대상이 아닙니다`);
    }
    return { ...r, WorkingTag: mode, CompanySeq: 1, PoPProcSeq: poPProcSeq, ProdPlanSeq: prodPlanSeq,
      TemplateSeq: num(r.TemplateSeq), ProcSrtDate: text(r.ProcSrtDate) } as BatchRow;
  });
}

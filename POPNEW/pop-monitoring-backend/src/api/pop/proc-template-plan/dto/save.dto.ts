import { BadRequestException } from '@nestjs/common';

// EVDM_TPDPOPTemplatePlan — PK(CompanySeq,TemplateSeq,TemplatProcNo,ProcTypeSeq,ProcTypeProcNo,ProcSeq).
// 편집: WorkStrDay/WorkStrTime/WorkEndDay/WorkEndTime(nvarchar16 자유문자열=n일차/시각), WorkerQty(decimal), ProcLocSeq.
// ★ MERGE-only: WorkingTag 없음(SP 미참조). ProcTypeSeq<=0 행은 SP가 드롭 → 선제외.
export interface SaveRow {
  TemplateSeq: number;
  TemplatProcNo: string;
  ProcTypeSeq: number;
  ProcTypeProcNo: string;
  ProcSeq: number;
  ProcLocSeq: number;
  WorkStrDay: string;
  WorkStrTime: string;
  WorkEndDay: string;
  WorkEndTime: string;
  WorkerQty: number;
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
function text(v: unknown): string {
  return v == null ? '' : String(v as string | number);
}

/** 저장 행 검증 + ProcTypeSeq<=0 제외(서버 사일런트 드롭 선반영). */
export function validateSaveRows(input: unknown): SaveRow[] {
  if (!Array.isArray(input)) throw new BadRequestException('rows: 배열');
  const out: SaveRow[] = [];
  input.forEach((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const procTypeSeq = num(r.ProcTypeSeq);
    if (procTypeSeq <= 0) return; // ProcTypeSeq<=0 = 빈행/그룹헤더 → 제외(저장 안 됨)
    const templateSeq = num(r.TemplateSeq);
    const procSeq = num(r.ProcSeq);
    const templatProcNo = text(r.TemplatProcNo).trim();
    const procTypeProcNo = text(r.ProcTypeProcNo).trim();
    if (!Number.isInteger(templateSeq) || templateSeq <= 0)
      throw new BadRequestException(`rows[${i}].TemplateSeq: 키(>0)`);
    if (!Number.isInteger(procSeq) || procSeq <= 0)
      throw new BadRequestException(`rows[${i}].ProcSeq: 키(>0)`);
    if (templatProcNo.length === 0)
      throw new BadRequestException(`rows[${i}].TemplatProcNo: 키 필수`);
    if (procTypeProcNo.length === 0)
      throw new BadRequestException(`rows[${i}].ProcTypeProcNo: 키 필수`);
    out.push({
      TemplateSeq: templateSeq,
      TemplatProcNo: templatProcNo,
      ProcTypeSeq: procTypeSeq,
      ProcTypeProcNo: procTypeProcNo,
      ProcSeq: procSeq,
      ProcLocSeq: num(r.ProcLocSeq),
      WorkStrDay: text(r.WorkStrDay), // 자유 문자열(날짜 아님)
      WorkStrTime: text(r.WorkStrTime),
      WorkEndDay: text(r.WorkEndDay),
      WorkEndTime: text(r.WorkEndTime),
      WorkerQty: num(r.WorkerQty),
    });
  });
  return out;
}

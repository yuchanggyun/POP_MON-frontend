import { BadRequestException } from '@nestjs/common';
// EVDM_PBOMProcTypeSeq — PK(CompanySeq,TemplateSeq,POPProcTypeSeq,ProcTypeSeq). Check dedup=(TemplateSeq,ProcTypeSeq).
export interface SaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  CompanySeq: number; TemplateSeq: number; POPProcTypeSeq: number; POPProcTypeName: string;
  ProcTypeSeq: number; ProcTypeName: string;
}
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const text = (v: unknown): string => (v == null ? '' : String(v as string | number));

export function validateSaveRows(input: unknown): SaveRow[] {
  if (!Array.isArray(input)) throw new BadRequestException('rows: 배열');
  const out: SaveRow[] = [];
  const seen = new Set<string>();
  input.forEach((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const tag = text(r.WorkingTag).toUpperCase();
    const templateSeq = num(r.TemplateSeq);
    const popProcTypeSeq = num(r.POPProcTypeSeq);
    const procTypeSeq = num(r.ProcTypeSeq);
    // 빈행 무음 제외: 미채움 신규행/그룹헤더(핵심키 미충족).
    if (templateSeq <= 0 || popProcTypeSeq <= 0 || procTypeSeq <= 0) return;
    if (!['A', 'U', 'D'].includes(tag)) throw new BadRequestException(`rows[${i}].WorkingTag: A/U/D`);
    // 배치 중복거부 = Check 규칙 미러(POPProcTypeSeq 무관, (TemplateSeq,ProcTypeSeq)).
    const key = `${templateSeq}|${procTypeSeq}`;
    if (seen.has(key)) throw new BadRequestException(`중복 배정 거부: TemplateSeq=${templateSeq} ProcTypeSeq=${procTypeSeq}`);
    seen.add(key);
    out.push({
      WorkingTag: tag as 'A' | 'U' | 'D', CompanySeq: 1,
      TemplateSeq: templateSeq, POPProcTypeSeq: popProcTypeSeq, POPProcTypeName: text(r.POPProcTypeName),
      ProcTypeSeq: procTypeSeq, ProcTypeName: text(r.ProcTypeName),
    });
  });
  return out;
}

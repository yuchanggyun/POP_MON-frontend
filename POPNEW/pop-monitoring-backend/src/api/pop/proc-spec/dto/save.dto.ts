import { BadRequestException } from '@nestjs/common';

// EVDM_TPDPOPProcSpec — 복합키(TemplateSeq,ProcTypeSeq,SpecSeq,SpecSerl), CompanySeq 없음.
// per-row WorkingTag: 'A' 신규(전컬럼) / 'U' 수정(SP가 CHK_YN·Remark만 반영) / 'D' 삭제.
export interface SaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  TemplateSeq: number; ProcTypeSeq: number; SpecSeq: number; SpecSerl: number;
  BizUnit: number; ControlNo: string; MINDATE: string; ProcTypeName: string;
  SpecDetailName: string; SpecDetailNameK: string; CHK_YN: string; Remark: string;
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
    const procTypeSeq = num(r.ProcTypeSeq);
    const specSeq = num(r.SpecSeq);
    const specSerl = num(r.SpecSerl);
    // 빈행 무음 제외: 그룹헤더(ProcTypeSeq<=0) + 미채움 신규행(비-D & (ControlNo=='0' or SpecSerl<=0)).
    if (procTypeSeq <= 0) return;
    if (tag !== 'D' && (text(r.ControlNo).trim() === '0' || specSerl <= 0)) return;
    // 경계검증(원본은 무가드 — 웹이 쓰레기행 생성 방지).
    if (!['A', 'U', 'D'].includes(tag)) throw new BadRequestException(`rows[${i}].WorkingTag: A/U/D`);
    if (templateSeq <= 0) throw new BadRequestException(`rows[${i}].TemplateSeq(>0)`);
    if (specSeq <= 0) throw new BadRequestException(`rows[${i}].SpecSeq(>0)`);
    if (specSerl <= 0) throw new BadRequestException(`rows[${i}].SpecSerl(>0)`);
    const key = `${templateSeq}|${procTypeSeq}|${specSeq}|${specSerl}`;
    if (seen.has(key)) throw new BadRequestException(`중복키 거부: ${key}`);
    seen.add(key);
    out.push({
      WorkingTag: tag as 'A' | 'U' | 'D',
      TemplateSeq: templateSeq, ProcTypeSeq: procTypeSeq, SpecSeq: specSeq, SpecSerl: specSerl,
      BizUnit: num(r.BizUnit), ControlNo: text(r.ControlNo), MINDATE: text(r.MINDATE ?? r.MinDate),
      ProcTypeName: text(r.ProcTypeName), SpecDetailName: text(r.SpecDetailName),
      SpecDetailNameK: text(r.SpecDetailNameK), CHK_YN: text(r.CHK_YN), Remark: text(r.Remark),
    });
  });
  return out;
}

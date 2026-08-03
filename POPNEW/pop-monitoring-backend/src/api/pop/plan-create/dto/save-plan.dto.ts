import { BadRequestException } from '@nestjs/common';
/**
 * 개별계획저장(DataBlock2) — WorkingTag는 행별이 아니라 "계획 단위 all-or-nothing"(mtd5_exec3 재현):
 * 신규=전행 A(PoPProcSeq 0), 기존=전행 U(동일 PoPProcSeq>0). 혼합·불일치는 400.
 * 그룹헤더(ProcTypeSeq<=0)는 무음 제외 — 원본 Check SP가 DELETE로 걸러주는 동작의 미러.
 * 여분 필드는 통과(_SCAOpenXmlToTemp 동적 적재 — DataBlock2 스키마 밖 필드는 무해).
 */
export interface SavePlanRow extends Record<string, unknown> {
  WorkingTag: 'A' | 'U';
  CompanySeq: number; PoPProcSeq: number; PoPProcSerl: number; ProdPlanSeq: number;
  SrtDate: string; EndDate: string;
}
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const text = (v: unknown): string => (v == null ? '' : String(v as string | number));
const DATE8 = /^\d{8}$/;

export function validateSavePlanRows(input: unknown): SavePlanRow[] {
  if (!Array.isArray(input)) throw new BadRequestException('rows: 배열');
  const kept = (input as Record<string, unknown>[])
    .map((raw) => (raw ?? {}) as Record<string, unknown>)
    .filter((r) => num(r.ProcTypeSeq) > 0); // 그룹헤더 무음 제외
  const out: SavePlanRow[] = [];
  let tag: 'A' | 'U' | null = null;
  let planSeq: number | null = null;
  kept.forEach((r, i) => {
    const t = text(r.WorkingTag).toUpperCase();
    if (t !== 'A' && t !== 'U') throw new BadRequestException(`rows[${i}].WorkingTag: A/U (삭제는 delete-all)`);
    if (tag === null) tag = t; else if (tag !== t)
      throw new BadRequestException('개별저장은 계획 단위 전행 A 또는 전행 U — 혼합 불가');
    const poPProcSeq = num(r.PoPProcSeq);
    if (t === 'A' && poPProcSeq !== 0) throw new BadRequestException(`rows[${i}]: A행은 PoPProcSeq=0(채번은 서버)`);
    if (t === 'U') {
      if (poPProcSeq <= 0) throw new BadRequestException(`rows[${i}]: U행은 PoPProcSeq>0`);
      if (planSeq === null) planSeq = poPProcSeq; else if (planSeq !== poPProcSeq)
        throw new BadRequestException('U행 PoPProcSeq 불일치 — 한 번에 한 계획만');
    }
    const prodPlanSeq = num(r.ProdPlanSeq);
    if (prodPlanSeq <= 0) throw new BadRequestException(`rows[${i}].ProdPlanSeq: >0`);
    const srtDate = text(r.SrtDate); const endDate = text(r.EndDate);
    if (!DATE8.test(srtDate) || !DATE8.test(endDate))
      throw new BadRequestException(`rows[${i}]: SrtDate/EndDate YYYYMMDD 8자리`);
    out.push({
      ...r, WorkingTag: t, CompanySeq: 1,
      PoPProcSeq: poPProcSeq, PoPProcSerl: num(r.PoPProcSerl), ProdPlanSeq: prodPlanSeq,
      SrtDate: srtDate, EndDate: endDate,
    });
  });
  return out;
}

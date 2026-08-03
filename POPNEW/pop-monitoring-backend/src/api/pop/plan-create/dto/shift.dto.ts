import { BadRequestException } from '@nestjs/common';
/** 일정변경 2종 — ★direct 실테이블 UPDATE(Check 없음, recon §4-C). 게이트+세션+본 DTO가 유일한 가드.
 *  WorkingTag는 ''(빈 문자열) 명시 — 미지정 시 buildWriteEnvelope가 'A'로 채워 원본(태그 없는 선택행)과 달라진다.
 *  DB2(개별)는 그룹헤더 행 400 — 원본 direct 경로에 없던 웹측 안전 가드(결정 #1). */
export interface ShiftRow extends Record<string, unknown> {
  WorkingTag: ''; CompanySeq: number; PoPProcSeq: number; ProdPlanSeq: number; AddDate: number;
}
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function validateShiftRows(input: unknown, block: 'DB1' | 'DB2'): ShiftRow[] {
  if (!Array.isArray(input)) throw new BadRequestException('rows: 배열');
  return (input as Record<string, unknown>[]).map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const poPProcSeq = num(r.PoPProcSeq);
    const prodPlanSeq = num(r.ProdPlanSeq);
    const addDate = num(r.AddDate);
    if (poPProcSeq <= 0) throw new BadRequestException(`rows[${i}].PoPProcSeq: 저장된 계획만 일정변경 가능`);
    if (prodPlanSeq <= 0) throw new BadRequestException(`rows[${i}].ProdPlanSeq: >0`);
    if (addDate === 0) throw new BadRequestException(`rows[${i}].AddDate: 0이 아닌 일수를 입력하세요`);
    if (addDate < -60) throw new BadRequestException(`rows[${i}].AddDate: -60일보다 과거로 미룰 수 없습니다`);
    if (block === 'DB2' && (num(r.PoPProcSerl) <= 0 || num(r.ProcTypeSeq) <= 0))
      throw new BadRequestException(`rows[${i}]: 그룹헤더 행은 일정변경 대상이 아닙니다`);
    return { ...r, WorkingTag: '' as const, CompanySeq: 1,
      PoPProcSeq: poPProcSeq, ProdPlanSeq: prodPlanSeq, AddDate: addDate } as ShiftRow;
  });
}

import { BadRequestException } from '@nestjs/common';
/** 일정변경(교정 포팅) — ★direct 실테이블 UPDATE(Check 없음, recon §4). 게이트+세션+본 DTO가 유일 가드.
 *  ★교정 핵심: (PoPProcSeq, ProdPlanSeq) 계획단위 dedupe(첫 행 유지). 원본 화면10은 공정행 그리드
 *  전행을 제출해 같은 계획이 행수만큼 반복 시프트될 위험이 있었다(recon §0-2) — 웹은 재현하지 않는다.
 *  WorkingTag ''(빈 문자열) 명시 — 미지정 시 buildWriteEnvelope가 'A'로 채운다(화면9 동일). */
export interface ShiftRow extends Record<string, unknown> {
  WorkingTag: ''; CompanySeq: number; PoPProcSeq: number; ProdPlanSeq: number; AddDate: number;
}
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function validateShiftAllRows(input: unknown): ShiftRow[] {
  if (!Array.isArray(input)) throw new BadRequestException('rows: 배열');
  const out: ShiftRow[] = [];
  const seen = new Set<string>();
  (input as Record<string, unknown>[]).forEach((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    if (!Number.isFinite(Number(r.PoPProcSeq))) throw new BadRequestException(`rows[${i}].PoPProcSeq: 숫자가 아닙니다`);
    if (!Number.isFinite(Number(r.ProdPlanSeq))) throw new BadRequestException(`rows[${i}].ProdPlanSeq: 숫자가 아닙니다`);
    const poPProcSeq = num(r.PoPProcSeq);
    const prodPlanSeq = num(r.ProdPlanSeq);
    const addDate = num(r.AddDate);
    if (poPProcSeq <= 0) throw new BadRequestException(`rows[${i}].PoPProcSeq: 저장된 계획만 일정변경 가능`);
    if (prodPlanSeq <= 0) throw new BadRequestException(`rows[${i}].ProdPlanSeq: >0`);
    if (addDate === 0) throw new BadRequestException(`rows[${i}].AddDate: 0이 아닌 일수를 입력하세요`);
    if (!Number.isInteger(addDate)) throw new BadRequestException(`rows[${i}].AddDate: 정수 일수를 입력하세요`);
    if (addDate < -60) throw new BadRequestException(`rows[${i}].AddDate: -60일보다 과거로 미룰 수 없습니다`);
    if (addDate > 365) throw new BadRequestException(`rows[${i}].AddDate: 365일을 초과할 수 없습니다`);
    const key = `${poPProcSeq}|${prodPlanSeq}`;
    if (seen.has(key)) return; // ★계획단위 dedupe — 교정 계약(무음 제외, 첫 행 유지)
    seen.add(key);
    // ★계약 5필드만 방출 — NET-ZERO 프로브 실증 봉투와 문자 동일(`{...r}` spread 금지, 미검증 필드 배제)
    out.push({ WorkingTag: '' as const, CompanySeq: 1,
      PoPProcSeq: poPProcSeq, ProdPlanSeq: prodPlanSeq, AddDate: addDate } as ShiftRow);
  });
  return out;
}

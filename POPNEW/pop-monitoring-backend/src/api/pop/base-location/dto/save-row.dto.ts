import { BadRequestException } from '@nestjs/common';
import { assertInt32 } from '../../meta-crud/numeric-range.util';

export interface SaveRowDto {
  WorkingTag: 'A' | 'U' | 'D';
  BizUnit: number;
  BizUnitName: string;
  ProcLocSeq: number;
  ProcLocName: string;
}

const TAGS = new Set(['A', 'U', 'D']);

export function validateSaveRows(input: unknown): SaveRowDto[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new BadRequestException('rows: 비어있지 않은 배열 필수');
  }
  return input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const tag = r.WorkingTag as string;
    if (!TAGS.has(tag))
      throw new BadRequestException(`rows[${i}].WorkingTag: A/U/D`);
    const bizUnit = Number(r.BizUnit);
    if (!Number.isInteger(bizUnit) || bizUnit <= 0) {
      throw new BadRequestException(`rows[${i}].BizUnit: 양의 정수`);
    }
    // G1-6 상한: EVDM_TPDPOPLocation.BizUnit 은 int(10,0) → 2147483648 은 400
    assertInt32(bizUnit, `rows[${i}].BizUnit`);
    const procLocSeq = Number(r.ProcLocSeq ?? 0);
    if (tag !== 'A' && (!Number.isInteger(procLocSeq) || procLocSeq <= 0)) {
      throw new BadRequestException(
        `rows[${i}].ProcLocSeq: U/D는 기존 키 필수`,
      );
    }
    // A행은 위 분기를 타지 않아 상한·정수·NaN 검사가 전무했다 → 전 태그 공통으로 건다.
    assertInt32(procLocSeq, `rows[${i}].ProcLocSeq`);
    const procLocName = String(r.ProcLocName ?? '').trim();
    if (tag !== 'D' && (procLocName.length === 0 || procLocName.length > 100)) {
      throw new BadRequestException(`rows[${i}].ProcLocName: 1~100자`);
    }
    return {
      WorkingTag: tag as SaveRowDto['WorkingTag'],
      BizUnit: bizUnit,
      BizUnitName: String(r.BizUnitName ?? ''),
      ProcLocSeq: procLocSeq,
      ProcLocName: procLocName,
    };
  });
}

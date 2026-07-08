import { BadRequestException } from '@nestjs/common';

export interface SaveRowDto {
  WorkingTag: 'A' | 'U' | 'D';
  ProcLocSeq: number;
  ProcSeq: string;
  ProcTypeSeq: number;
  LocSeq: number;
  IsDefault: string;
  ProcName: string;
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
    if (!TAGS.has(tag)) throw new BadRequestException(`rows[${i}].WorkingTag: A/U/D`);
    const locSeq = Number(r.LocSeq ?? 0);
    if (tag !== 'A' && (!Number.isInteger(locSeq) || locSeq <= 0)) {
      throw new BadRequestException(`rows[${i}].LocSeq: U/D는 기존 키 필수`);
    }
    const procLocSeq = Number(r.ProcLocSeq);
    const procSeq = String(r.ProcSeq ?? '').trim();
    if (tag !== 'D') {
      if (!Number.isInteger(procLocSeq) || procLocSeq <= 0) {
        throw new BadRequestException(`rows[${i}].ProcLocSeq: 양의 정수`);
      }
      if (procSeq.length === 0) {
        throw new BadRequestException(`rows[${i}].ProcSeq: 필수`);
      }
    }
    const isDefault = String(r.IsDefault ?? '').trim() === '1' ? '1' : '0';
    return {
      WorkingTag: tag as SaveRowDto['WorkingTag'],
      ProcLocSeq: Number.isFinite(procLocSeq) ? procLocSeq : 0,
      ProcSeq: procSeq,
      ProcTypeSeq: 0, // 그리드 미노출·NOT NULL → 0 고정
      LocSeq: locSeq,
      IsDefault: isDefault,
      ProcName: String(r.ProcName ?? ''),
      ProcLocName: String(r.ProcLocName ?? ''),
    };
  });
}

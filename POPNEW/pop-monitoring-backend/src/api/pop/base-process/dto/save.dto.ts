import { BadRequestException } from '@nestjs/common';

export interface MasterSaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  ProcSeq: number;
  ProcName: string;
  Remark: string;
  FileSeq: number;
  FileName: string;
}
export interface DetailSaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  ProcLocSeq: number;
  ProcTypeSeq: number;
  LocSeq: number;
  IsDefault: string;
  ProcLocName: string;
  ProcTypeName: string;
}
const TAGS = new Set(['A', 'U', 'D']);

export function validateMasterRows(input: unknown): MasterSaveRow[] {
  if (!Array.isArray(input)) throw new BadRequestException('master: 배열');
  return input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const tag = r.WorkingTag as string;
    if (!TAGS.has(tag))
      throw new BadRequestException(`master[${i}].WorkingTag: A/U/D`);
    const procSeq = Number(r.ProcSeq ?? 0);
    if (tag !== 'A' && (!Number.isInteger(procSeq) || procSeq <= 0))
      throw new BadRequestException(`master[${i}].ProcSeq: U/D는 기존키`);
    const procName = String(r.ProcName ?? '').trim();
    if (tag !== 'D' && (procName.length === 0 || procName.length > 100))
      throw new BadRequestException(`master[${i}].ProcName: 1~100자`);
    return {
      WorkingTag: tag as MasterSaveRow['WorkingTag'],
      ProcSeq: procSeq,
      ProcName: procName,
      Remark: String(r.Remark ?? ''),
      FileSeq: Number(r.FileSeq ?? 0),
      FileName: String(r.FileName ?? ''),
    };
  });
}

export function validateDetailRows(input: unknown): DetailSaveRow[] {
  if (!Array.isArray(input)) throw new BadRequestException('detail: 배열');
  return input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const tag = r.WorkingTag as string;
    if (!TAGS.has(tag))
      throw new BadRequestException(`detail[${i}].WorkingTag: A/U/D`);
    const locSeq = Number(r.LocSeq ?? 0);
    if (tag !== 'A' && (!Number.isInteger(locSeq) || locSeq <= 0))
      throw new BadRequestException(`detail[${i}].LocSeq: U/D는 기존키`);
    const procLocSeq = Number(r.ProcLocSeq);
    const procTypeSeq = Number(r.ProcTypeSeq);
    if (tag !== 'D') {
      if (!Number.isInteger(procLocSeq) || procLocSeq <= 0)
        throw new BadRequestException(
          `detail[${i}].ProcLocSeq: 양의정수(로케이션 선택)`,
        );
      // ProcTypeSeq: PK구성열+NOT NULL+원본 Check 필수 → 반드시 >0 (공정흐름 선택 강제)
      if (!Number.isInteger(procTypeSeq) || procTypeSeq <= 0)
        throw new BadRequestException(
          `detail[${i}].ProcTypeSeq: 공정흐름 선택 필수(>0)`,
        );
    }
    return {
      WorkingTag: tag as DetailSaveRow['WorkingTag'],
      ProcLocSeq: Number.isFinite(procLocSeq) ? procLocSeq : 0,
      ProcTypeSeq: Number.isFinite(procTypeSeq) ? procTypeSeq : 0,
      LocSeq: locSeq,
      IsDefault: String(r.IsDefault ?? '').trim() === '1' ? '1' : '0',
      ProcLocName: String(r.ProcLocName ?? ''),
      ProcTypeName: String(r.ProcTypeName ?? ''),
    };
  });
}

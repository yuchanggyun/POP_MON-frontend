import { BadRequestException } from '@nestjs/common';
import { assertInt32 } from '../../meta-crud/numeric-range.util';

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
    // G1-6 상한: EVDM_TPDPOPBaseProcess.ProcSeq 는 int(10,0). A행도 검사한다.
    assertInt32(procSeq, `master[${i}].ProcSeq`);
    const procName = String(r.ProcName ?? '').trim();
    if (tag !== 'D' && (procName.length === 0 || procName.length > 100))
      throw new BadRequestException(`master[${i}].ProcName: 1~100자`);
    // G1-6 상한: FileSeq 도 int(10,0). 기존엔 검사가 전무해 NaN 까지 통과했다.
    const fileSeq = assertInt32(Number(r.FileSeq ?? 0), `master[${i}].FileSeq`);
    return {
      WorkingTag: tag as MasterSaveRow['WorkingTag'],
      ProcSeq: procSeq,
      ProcName: procName,
      Remark: String(r.Remark ?? ''),
      FileSeq: fileSeq,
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
    // G1-6 상한: EVDM_TPDPOPLocationProc.LocSeq 는 int(10,0). A행도 검사한다.
    assertInt32(locSeq, `detail[${i}].LocSeq`);
    // D행은 두 값 미전송이 허용되므로 NaN→0 정규화를 먼저 하고(기존 동작 유지) 범위를 건다.
    const procLocSeqRaw = Number(r.ProcLocSeq);
    const procTypeSeqRaw = Number(r.ProcTypeSeq);
    const procLocSeq = Number.isFinite(procLocSeqRaw) ? procLocSeqRaw : 0;
    const procTypeSeq = Number.isFinite(procTypeSeqRaw) ? procTypeSeqRaw : 0;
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
    // G1-6 상한: ProcLocSeq/ProcTypeSeq 모두 int(10,0)
    assertInt32(procLocSeq, `detail[${i}].ProcLocSeq`);
    assertInt32(procTypeSeq, `detail[${i}].ProcTypeSeq`);
    return {
      WorkingTag: tag as DetailSaveRow['WorkingTag'],
      ProcLocSeq: procLocSeq,
      ProcTypeSeq: procTypeSeq,
      LocSeq: locSeq,
      IsDefault: String(r.IsDefault ?? '').trim() === '1' ? '1' : '0',
      ProcLocName: String(r.ProcLocName ?? ''),
      ProcTypeName: String(r.ProcTypeName ?? ''),
    };
  });
}

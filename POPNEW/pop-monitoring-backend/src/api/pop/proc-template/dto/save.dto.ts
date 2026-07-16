import { BadRequestException } from '@nestjs/common';

// 마스터 EVDM_TPDPOPTemplate — PK CompanySeq+ClassSeq+TemplateSeq(int).
// ClassSeq는 PK 구성원 + NOT NULL → A/U 필수. TemplateName은 Check가 중복차단하는 자연키.
export interface MasterSaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  TemplateSeq: number; // A=0(백엔드 채번)
  ClassSeq: number; // = _TDAUMinor.MinorSeq (품목중분류 MajorSeq=2002)
  ClassName: string;
  TemplateName: string;
  Remark: string;
}

// 디테일 EVDM_TPDPOPTemplateItem — PK CompanySeq+TemplateSeq+Serl(int).
// TemplateSeq(부모키)·Serl(A행 채번)은 백엔드 주입. ProcTypeSeq/ProcNo/IsLastProc/ToProcNo 전부 NOT NULL.
export interface DetailSaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  Serl: number; // U/D 기존키
  ProcTypeSeq: number; // → EVDM_TPDPOPProcType (화면4 마스터)
  ProcTypeName: string;
  ProcNo: number;
  IsLastProc: string; // nchar(200) 패딩 '1'/'0'
  ToProcNo: number;
}

const TAGS = new Set(['A', 'U', 'D']);

/** 숫자 강제(NaN/공백/undefined → 0). */
function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
/** unknown 필드 안전 문자열화(null/undefined→''). */
function text(v: unknown): string {
  return v == null ? '' : String(v as string | number);
}
/** nchar(200) 패딩 체크박스값 정규화: 트림 후 '1'만 '1', 그 외 전부 '0'. */
function normBool(v: unknown): string {
  return text(v).trim() === '1' ? '1' : '0';
}

export function validateMasterRows(input: unknown): MasterSaveRow[] {
  if (!Array.isArray(input)) throw new BadRequestException('master: 배열');
  return input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const tag = r.WorkingTag as string;
    if (!TAGS.has(tag))
      throw new BadRequestException(`master[${i}].WorkingTag: A/U/D`);
    const templateSeq = num(r.TemplateSeq);
    if (tag !== 'A' && (!Number.isInteger(templateSeq) || templateSeq <= 0))
      throw new BadRequestException(`master[${i}].TemplateSeq: U/D는 기존키(>0)`);
    const classSeq = num(r.ClassSeq);
    const templateName = text(r.TemplateName).trim();
    if (tag !== 'D') {
      // 자연키 TemplateName(Check SP가 중복차단) — 1~200자
      if (templateName.length === 0 || templateName.length > 200)
        throw new BadRequestException(`master[${i}].TemplateName: 1~200자`);
      // ClassSeq는 PK 구성원 + NOT NULL → 선제 차단
      if (!Number.isInteger(classSeq) || classSeq <= 0)
        throw new BadRequestException(
          `master[${i}].ClassSeq: 품목중분류 선택 필수(>0)`,
        );
    }
    return {
      WorkingTag: tag as MasterSaveRow['WorkingTag'],
      TemplateSeq: templateSeq,
      ClassSeq: classSeq,
      ClassName: text(r.ClassName),
      TemplateName: templateName,
      Remark: text(r.Remark),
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
    const serl = num(r.Serl);
    if (tag !== 'A' && (!Number.isInteger(serl) || serl <= 0))
      throw new BadRequestException(`detail[${i}].Serl: U/D는 기존키(>0)`);

    const procTypeSeq = num(r.ProcTypeSeq);
    const procNo = num(r.ProcNo);
    const toProcNo = num(r.ToProcNo);
    if (tag !== 'D') {
      // 공정흐름 선택 필수(ProcTypeName 코드헬프 seqField=ProcTypeSeq, NOT NULL)
      if (!Number.isInteger(procTypeSeq) || procTypeSeq <= 0)
        throw new BadRequestException(
          `detail[${i}].ProcTypeSeq: 공정흐름 선택 필수(>0)`,
        );
      // ProcNo 공정순서 NOT NULL (교차행 유일성은 ItemCheck 위임)
      if (!Number.isInteger(procNo) || procNo <= 0)
        throw new BadRequestException(`detail[${i}].ProcNo: 공정순서(>0)`);
      // ToProcNo NOT NULL — 비최종행도 값 필요(0 허용)
      if (!Number.isInteger(toProcNo) || toProcNo < 0)
        throw new BadRequestException(
          `detail[${i}].ToProcNo: 후속공정순서(정수 0 이상)`,
        );
    }
    return {
      WorkingTag: tag as DetailSaveRow['WorkingTag'],
      Serl: serl,
      ProcTypeSeq: procTypeSeq,
      ProcTypeName: text(r.ProcTypeName),
      ProcNo: procNo,
      IsLastProc: normBool(r.IsLastProc),
      ToProcNo: toProcNo,
    };
  });
}

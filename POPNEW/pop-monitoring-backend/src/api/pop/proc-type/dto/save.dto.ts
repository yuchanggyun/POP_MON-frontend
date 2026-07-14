import { BadRequestException } from '@nestjs/common';

// 마스터 EVDM_TPDPOPProcType — PK CompanySeq+ProcTypeSeq(int). 전 컬럼 NOT NULL(Remark='' 허용).
export interface MasterSaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  ProcTypeSeq: number; // A=0(백엔드 채번)
  ProcTypeName: string;
  Remark: string;
}

// 디테일 EVDM_TPDPOPProcTypeItem — PK CompanySeq+ProcTypeSeq+Serl(int). ProcTypeSeq/Serl 백엔드 주입.
export interface DetailSaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  Serl: number; // U/D 기존키(백엔드 채번은 A)
  ProcNo: number;
  ProcSeq: number;
  ProcName: string;
  IsProcQC: string; // '1'/'0'
  IsLastProc: string;
  IsBNProc: string;
  IsCriticalPath: string;
  OverLapRate: number;
  ToProcNo: number;
  SMToProcMovQty: number;
  SMToProcMovTypeName: string;
  BizUnit: number; // = FactUnit 코드(NOT NULL) → A/U >0
  BizUnitName: string;
  WC: number;
  WCName: string;
  TimeUnit: number; // NOT NULL → A/U >0
  TimeUnitName: string;
  StdWorkTime: number;
  MatCostRate: number;
  LabCostRate: number;
  EtcCostRate: number;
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
    const procTypeSeq = num(r.ProcTypeSeq);
    if (tag !== 'A' && (!Number.isInteger(procTypeSeq) || procTypeSeq <= 0))
      throw new BadRequestException(
        `master[${i}].ProcTypeSeq: U/D는 기존키(>0)`,
      );
    const procTypeName = text(r.ProcTypeName).trim();
    // A/U는 자연키 ProcTypeName 필수(1~200). D는 기존키만.
    if (tag !== 'D' && (procTypeName.length === 0 || procTypeName.length > 200))
      throw new BadRequestException(`master[${i}].ProcTypeName: 1~200자`);
    return {
      WorkingTag: tag as MasterSaveRow['WorkingTag'],
      ProcTypeSeq: procTypeSeq,
      ProcTypeName: procTypeName,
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

    const procSeq = num(r.ProcSeq);
    const procNo = num(r.ProcNo);
    const bizUnit = num(r.BizUnit);
    const timeUnit = num(r.TimeUnit);
    if (tag !== 'D') {
      // 공정 선택 필수(ProcName 코드헬프 seqField=ProcSeq)
      if (!Number.isInteger(procSeq) || procSeq <= 0)
        throw new BadRequestException(
          `detail[${i}].ProcSeq: 공정 선택 필수(>0)`,
        );
      // ProcNo 공정순서(교차행 유일성은 ItemCheck 위임, 값 자체는 >0)
      if (!Number.isInteger(procNo) || procNo <= 0)
        throw new BadRequestException(`detail[${i}].ProcNo: 공정순서(>0)`);
      // BizUnit(=FactUnit 코드) NOT NULL → 선제 차단
      if (!Number.isInteger(bizUnit) || bizUnit <= 0)
        throw new BadRequestException(
          `detail[${i}].BizUnit: 생산사업장(FactUnit) 선택 필수(>0)`,
        );
      // TimeUnit NOT NULL → 선제 차단
      if (!Number.isInteger(timeUnit) || timeUnit <= 0)
        throw new BadRequestException(
          `detail[${i}].TimeUnit: 시간단위 선택 필수(>0)`,
        );
    }
    return {
      WorkingTag: tag as DetailSaveRow['WorkingTag'],
      Serl: serl,
      ProcNo: procNo,
      ProcSeq: procSeq,
      ProcName: text(r.ProcName),
      IsProcQC: normBool(r.IsProcQC),
      IsLastProc: normBool(r.IsLastProc),
      IsBNProc: normBool(r.IsBNProc),
      IsCriticalPath: normBool(r.IsCriticalPath),
      OverLapRate: num(r.OverLapRate),
      ToProcNo: num(r.ToProcNo),
      SMToProcMovQty: num(r.SMToProcMovQty),
      SMToProcMovTypeName: text(r.SMToProcMovTypeName),
      BizUnit: bizUnit,
      BizUnitName: text(r.BizUnitName),
      WC: num(r.WC),
      WCName: text(r.WCName),
      TimeUnit: timeUnit,
      TimeUnitName: text(r.TimeUnitName),
      StdWorkTime: num(r.StdWorkTime),
      MatCostRate: num(r.MatCostRate),
      LabCostRate: num(r.LabCostRate),
      EtcCostRate: num(r.EtcCostRate),
    };
  });
}

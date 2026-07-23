import { escapeXml } from 'src/common/utils/xml.util';
import { WorkOkqtyRow } from './work-okqty.repository';

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2003743 (POP공수(양품수량) 조회_EVDM)의 조회 체인 1종 +
 * 조회조건 코드헬프 1종만 등록.
 * 저장 체인(K-WF ServiceSeq=2894, _SCOMCloseItemCheck/_SPDSFCWorkReportSave 등)은
 * 스펙 범위 제외 — 등재 금지, helptext 미열람.
 * (근거: .tmp/pop-web-batch1/briefs/pop-web-batch1-work-okqty-brief.md §A/§H.5)
 */
export const WORK_OKQTY_SP_WHITELIST = {
  // 본조회 — svc 2003174/MethodSeq10 (표준 봉투 시그니처)
  evdm_TPDPOPDailyWorkOKQtyQuery: { serviceSeq: 2003174 },
  // 코드헬프 — 생산사업장(60001)
  _SCACodeHelpFactUnit: { codeHelpSeq: 60001 },
} as const;

export type WorkOkqtyWhitelistedSp = keyof typeof WORK_OKQTY_SP_WHITELIST;

export const WORK_OKQTY_PGM_SEQ = 2003743;

export function assertWorkOkqtySpWhitelisted(
  spName: string,
): asserts spName is WorkOkqtyWhitelistedSp {
  if (!(spName in WORK_OKQTY_SP_WHITELIST)) {
    throw new Error(`SP not whitelisted (read-only gate): ${spName}`);
  }
}

/** K-System 표준 조회 봉투: <ROOT><DataBlock1>…</DataBlock1></ROOT> */
export function buildEnvelope(fields: Record<string, unknown>): string {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}

/* ------------------------------------------------------------------ */
/* SP 원본 결과셋(PascalCase) → 그리드 표시용 Row(camelCase) 매핑        */
/* 브리프 C표 59컬럼 기준 — 순수함수(DB 미의존, 단위테스트 가능)          */
/* ------------------------------------------------------------------ */

/** evdm_TPDPOPDailyWorkOKQtyQuery 원본 결과행 (필요 컬럼만 타입 선언) */
export interface RawWorkOkqtyRow {
  ProdPlanNo?: unknown;
  WorkOrderNo?: unknown;
  WorkOrderSeq?: unknown;
  WorkOrderSerl?: unknown;
  WorkingDate?: unknown;
  ModelName?: unknown;
  SerialNo?: unknown;
  ProcTypeName?: unknown;
  ToTalWorkTime?: unknown;
  AllToTalWorkTime?: unknown;
  MonthlyOKQty?: unknown;
  AllOKQty?: unknown;
  ProcHour?: unknown;
  WorkCenterSeq?: unknown;
  GoodItemSeq?: unknown;
  ProcRev?: unknown;
  ItemBomRevName?: unknown;
  ProcSeq?: unknown;
  PJTSeq?: unknown;
  WBSSeq?: unknown;
  AssyItemSeq?: unknown;
  ProdUnitSeq?: unknown;
  OrderQty?: unknown;
  ProgressQty?: unknown;
  WorkStartTime?: unknown;
  WorkEndTime?: unknown;
  WorkHour?: unknown;
  EmpSeq?: unknown;
  WorkerQty?: unknown;
  RealLotNo?: unknown;
  WorkType?: unknown;
  Remark?: unknown;
  ChainGoodsSeq?: unknown;
  IsProcQC?: unknown;
  IsLastProc?: unknown;
  IsPjt?: unknown;
  FactUnit?: unknown;
  DeptSeq?: unknown;
  CustSeq?: unknown;
  WorkDate?: unknown;
  BadQty?: unknown;
  StdUnitBadQty?: unknown;
  SerialNoFrom?: unknown;
  WorkCondition1?: unknown;
  WorkCondition2?: unknown;
  WorkCondition3?: unknown;
  WorkCondition4?: unknown;
  WorkCondition5?: unknown;
  WorkCondition6?: unknown;
  SubEtcInSeq?: unknown;
  FromSeq?: unknown;
  FromSerl?: unknown;
  FromQty?: unknown;
  FromTableSeq?: unknown;
  ToTableSeq?: unknown;
  FromPgmSeq?: unknown;
  ToPgmSeq?: unknown;
  PrevFromTableSeq?: unknown;
  Flag?: unknown;
  // 그 외(TemplatProcNo/WorkTimeGroup/IDX_NO/FactUnitOld/DeptSeqOld/WorkDateOld)는
  // §6b 캡션 없음(브리프 C표) — 그리드 미표시, 매핑 대상 아님. 통과값은 무시한다.
  [key: string]: unknown;
}

function toStr(v: unknown): string {
  return v == null ? '' : String(v);
}

function toNum(v: unknown): number {
  if (v == null) return 0;
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
}

function toNullableNum(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

export function mapWorkOkqtyRow(raw: RawWorkOkqtyRow): WorkOkqtyRow {
  return {
    prodPlanNo: toStr(raw.ProdPlanNo),
    workOrderNo: toStr(raw.WorkOrderNo),
    workOrderSeq: toNum(raw.WorkOrderSeq),
    workOrderSerl: toNum(raw.WorkOrderSerl),
    workingDate: toStr(raw.WorkingDate),
    modelName: toStr(raw.ModelName),
    serialNo: toStr(raw.SerialNo),
    procTypeName: toStr(raw.ProcTypeName),
    toTalWorkTime: toStr(raw.ToTalWorkTime),
    allToTalWorkTime: toStr(raw.AllToTalWorkTime),
    monthlyOKQty: toNullableNum(raw.MonthlyOKQty),
    allOKQty: toNullableNum(raw.AllOKQty),
    procHour: toNullableNum(raw.ProcHour),
    workCenterSeq: toNum(raw.WorkCenterSeq),
    goodItemSeq: toNum(raw.GoodItemSeq),
    procRev: toStr(raw.ProcRev),
    itemBomRevName: toStr(raw.ItemBomRevName),
    procSeq: toNum(raw.ProcSeq),
    pjtSeq: toNum(raw.PJTSeq),
    wbsSeq: toNum(raw.WBSSeq),
    assyItemSeq: toNum(raw.AssyItemSeq),
    prodUnitSeq: toNum(raw.ProdUnitSeq),
    orderQty: toNum(raw.OrderQty),
    progressQty: toNum(raw.ProgressQty),
    workStartTime: toStr(raw.WorkStartTime),
    workEndTime: toStr(raw.WorkEndTime),
    workHour: toNum(raw.WorkHour),
    empSeq: toNum(raw.EmpSeq),
    workerQty: toNum(raw.WorkerQty),
    realLotNo: toStr(raw.RealLotNo),
    workType: toNum(raw.WorkType),
    remark: toStr(raw.Remark),
    chainGoodsSeq: toNum(raw.ChainGoodsSeq),
    isProcQC: toNum(raw.IsProcQC),
    isLastProc: toNum(raw.IsLastProc),
    isPjt: toNum(raw.IsPjt),
    factUnit: toNum(raw.FactUnit),
    deptSeq: toNum(raw.DeptSeq),
    custSeq: toNum(raw.CustSeq),
    workDate: toStr(raw.WorkDate),
    badQty: toNum(raw.BadQty),
    stdUnitBadQty: toNum(raw.StdUnitBadQty),
    serialNoFrom: toStr(raw.SerialNoFrom),
    workCondition1: toStr(raw.WorkCondition1),
    workCondition2: toStr(raw.WorkCondition2),
    workCondition3: toStr(raw.WorkCondition3),
    workCondition4: toNum(raw.WorkCondition4),
    workCondition5: toNum(raw.WorkCondition5),
    workCondition6: toNum(raw.WorkCondition6),
    subEtcInSeq: toNum(raw.SubEtcInSeq),
    fromSeq: toNum(raw.FromSeq),
    fromSerl: toNum(raw.FromSerl),
    fromQty: toNum(raw.FromQty),
    fromTableSeq: toNum(raw.FromTableSeq),
    toTableSeq: toNum(raw.ToTableSeq),
    fromPgmSeq: toNum(raw.FromPgmSeq),
    toPgmSeq: toNum(raw.ToPgmSeq),
    prevFromTableSeq: toNum(raw.PrevFromTableSeq),
    flag: toStr(raw.Flag),
  };
}

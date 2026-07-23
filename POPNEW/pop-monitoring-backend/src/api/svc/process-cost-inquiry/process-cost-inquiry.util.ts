import { escapeXml } from 'src/common/utils/xml.util';

/**
 * evdm_SSIASCustProcCostQuery 화면 PgmSeq (2002628, discovery 확정).
 * K-WF 서비스(Svc=2000363/Meth=1 "조회")의 ProcessServiceSeq — SP 소스 실측 결과
 * @ServiceSeq는 _SCAOpenXmlToTemp가 채우는 #TSIASCustProc(미사용 임시테이블) 조회에만
 * 쓰이고 본 목록 SELECT 분기(ProcSeq=0, InOutFlag=0)에는 전혀 영향 없음 — 그대로 원값 전달.
 */
export const PROCESS_COST_INQUIRY_PGM_SEQ = 2002628;
export const PROCESS_COST_INQUIRY_SERVICE_SEQ = 2000363;
export const PROCESS_COST_INQUIRY_SP = 'evdm_SSIASCustProcCostQuery';

/** 컨트롤러 쿼리스트링(camelCase) → SP OPENXML(DataBlock2) 필드 원시값. */
export interface ProcessCostInquiryQuery {
  procNo?: string;
  itemName?: string;
  itemNo?: string;
  smChargeType?: string;
  umCostType?: string;
  procDateFr?: string;
  procDateTo?: string;
  bizUnit?: string;
  empSeq?: string;
  deptSeq?: string;
  recvNo?: string;
  custSeq?: string;
  serialNo?: string;
  lotNo?: string;
  suffName?: string;
  smExpType?: string;
  includeCost?: string;
  asProcCd?: string;
}

/** SP에 실제로 실어보낼 필터 값 (타입 정리·기본값 적용 완료). */
export interface ProcessCostInquiryFilter {
  procNo: string;
  itemName: string;
  itemNo: string;
  smChargeType: number;
  umCostType: number;
  procDateFr: string;
  procDateTo: string;
  bizUnit: number;
  empSeq: number;
  deptSeq: number;
  recvNo: string;
  custSeq: number;
  serialNo: string;
  lotNo: string;
  suffName: string;
  smExpType: number;
  includeCost: '0' | '1';
  asProcCd: number;
}

function toInt(v: string | undefined, fallback = 0): number {
  if (v === undefined || v === '') return fallback;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/** 일자범위 미지정 시 최근 90일로 강제 — 무필터 전체스캔(19990101~99990101) 방지. */
function defaultDateRange(): { fr: string; to: string } {
  const to = new Date();
  const fr = new Date();
  fr.setDate(fr.getDate() - 90);
  return { fr: ymd(fr), to: ymd(to) };
}

export function normalizeQuery(
  q: ProcessCostInquiryQuery,
): ProcessCostInquiryFilter {
  const fallback = defaultDateRange();
  const includeCostRaw = q.includeCost === '1' ? '1' : '0';
  return {
    procNo: q.procNo?.trim() ?? '',
    itemName: q.itemName?.trim() ?? '',
    itemNo: q.itemNo?.trim() ?? '',
    smChargeType: toInt(q.smChargeType, 0),
    umCostType: toInt(q.umCostType, 0),
    procDateFr: q.procDateFr?.trim() || fallback.fr,
    procDateTo: q.procDateTo?.trim() || fallback.to,
    bizUnit: toInt(q.bizUnit, 0),
    empSeq: toInt(q.empSeq, 0),
    deptSeq: toInt(q.deptSeq, 0),
    recvNo: q.recvNo?.trim() ?? '',
    custSeq: toInt(q.custSeq, 0),
    serialNo: q.serialNo?.trim() ?? '',
    lotNo: q.lotNo?.trim() ?? '',
    suffName: q.suffName?.trim() ?? '',
    smExpType: toInt(q.smExpType, 0),
    includeCost: includeCostRaw,
    asProcCd: toInt(q.asProcCd, 0),
  };
}

/**
 * SP 본문 OPENXML(@docHandle, N'/ROOT/DataBlock2', ...) WITH(...) 절과 1:1 대응.
 * ProcSeq/InOutFlag는 목록 조회 분기(0/0) 고정 — 점프(단건/그룹)용 다른 분기는 이 화면 범위 밖.
 */
export function buildProcessCostInquiryXml(f: ProcessCostInquiryFilter): string {
  const fields: Record<string, string | number> = {
    ProcNo: escapeXml(f.procNo),
    ItemName: escapeXml(f.itemName),
    ItemNo: escapeXml(f.itemNo),
    SMChargeType: f.smChargeType,
    UMCostType: f.umCostType,
    ProcDateFr: escapeXml(f.procDateFr),
    ProcDateTo: escapeXml(f.procDateTo),
    BizUnit: f.bizUnit,
    EmpSeq: f.empSeq,
    DeptSeq: f.deptSeq,
    RecvNo: escapeXml(f.recvNo),
    CustSeq: f.custSeq,
    SerialNo: escapeXml(f.serialNo),
    LotNo: escapeXml(f.lotNo),
    SuffName: escapeXml(f.suffName),
    BuyerSellDate: '',
    SMExpType: f.smExpType,
    ProcSeq: 0,
    IncludeCost: f.includeCost,
    ASProcCd: f.asProcCd,
    InOutFlag: 0,
  };
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${v}</${k}>`)
    .join('');
  return `<ROOT><DataBlock2>${inner}</DataBlock2></ROOT>`;
}

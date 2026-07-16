// POST /api/sl-invoice/write — 화면 2002821 거래명세서(EVDM_FrmSLInvoice) 생성(A) 단일 엔드포인트.
// 게이트: INVOICE_WRITE_ENABLED !== 'true' → 403 (체인/게이트는 배포하되 실행 차단, 기본 OFF).
//   ⚠ 라이브 쓰기는 Task 12(.226 격리)에서만. 본 태스크는 403 검증만 가능.
// 보안 경계(WRITE SECURITY BOUNDARY): 클라이언트 header/items에서 화이트리스트 필드만 골라 coerce
//   복사한다(raw spread 금지 — 필드 밀반입 차단). 화이트리스트 출처 = lib/slInvoiceCodes.mjs의
//   WRITE_HEADER_KEYS(25)/WRITE_ITEM_KEYS(25)(순수 import). 채번키(InvoiceSeq/InvoiceNo/InvoiceSerl)와
//   서버설정 컬럼(WorkingTag/CompanySeq)은 목록에 있어도 명시 제외 — 실행기가 'A'를 서버강제하고
//   Check SP가 채번을 주입한다(호출자가 실어도 버림). 그 뒤 execInvoiceCreateChain(다중블록 봉투+
//   채번/Serl 브리지)에 위임.
// 필드 계약 실측: probe §2 NOT NULL(.206). 웹 required = 라인 6필드뿐(§2.2). 헤더 required 0(§2.1).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { execInvoiceCreateChain, isInvoiceWriteEnabled, firstErrorMessage } from '../../../lib/ksXmlWrite.mjs';
// @ts-ignore — 화이트리스트 출처(순수 import)
import { WRITE_HEADER_KEYS, WRITE_ITEM_KEYS } from '../../../lib/slInvoiceCodes.mjs';

const ITEMS_MAX = 200;

type FieldSpec = { key: string; type: 'int' | 'num' | 'flag' | 'str'; required: boolean; max?: number };

// 채번키/서버설정 컬럼 — 화이트리스트에 실려도 명시 제외(실행기가 강제·주입). 현재 WRITE_*_KEYS엔
// 이미 없지만, 목록이 바뀌어도 여기서 최종 차단(방어선 이중화).
const NABEON_SERVER_KEYS = new Set(['InvoiceSeq', 'InvoiceNo', 'InvoiceSerl', 'WorkingTag', 'CompanySeq']);

// 필드 타입/제약 메타(키 → 타입). 화이트리스트는 WRITE_*_KEYS가 권위이고, 타입은 여기서 공급한다.
// 목록의 키가 메타에 없으면 모듈 로드 시 throw(무타입 필드가 조용히 배포되는 것을 차단).
const HEADER_META: Record<string, { type: FieldSpec['type']; max?: number }> = {
  BizUnit: { type: 'int' },
  SMExpKind: { type: 'int' },
  InvoiceDate: { type: 'str', max: 20 }, // YYYYMMDD
  UMOutKind: { type: 'int' },
  DeptSeq: { type: 'int' },
  EmpSeq: { type: 'int' },
  CustSeq: { type: 'int' },
  BKCustSeq: { type: 'int' },
  AGCustSeq: { type: 'int' },
  DVPlaceSeq: { type: 'int' },
  CurrSeq: { type: 'int' },
  ExRate: { type: 'num' },
  IsOverCredit: { type: 'flag' },
  IsMinAmt: { type: 'flag' },
  IsStockSales: { type: 'flag' },
  Remark: { type: 'str', max: 500 },
  Memo: { type: 'str', max: 500 },
  ArrivalDate: { type: 'str', max: 20 },
  ArrivalTime: { type: 'str', max: 20 },
  IsDelvCfm: { type: 'flag' },
  SMSalesCrtKind: { type: 'int' },
  SMConsignKind: { type: 'int' },
  SMTransKind: { type: 'int' },
  UMDVConditionSeq: { type: 'int' },
  IsPJT: { type: 'flag' },
};

// ★ 웹 required = 라인 6필드(probe §2.2 NOT NULL ∩ ISNULL 미래핑). CompanySeq(서버)/InvoiceSeq·
//   InvoiceSerl(채번)은 채널 공급 제외 → 남는 6개만 라인별 검증.
//   ⚠ "필수"는 **존재 + 타입**이지 양수가 아니다:
//     · LotNo/SerialNo(nvarchar(30) NOT NULL) → 빈 문자열 ''은 유효, NULL/undefined만 위반.
//     · UMEtcOutKind/TrustCustSeq(int) → 0 허용(UMEtcOutKind=0은 §4.2 정상값, TrustCustSeq=0은 비위탁).
//     · ItemPrice/CustPrice(decimal) → 0 허용.
const ITEM_META: Record<string, { type: FieldSpec['type']; required?: boolean; max?: number }> = {
  ItemPrice: { type: 'num', required: true },
  CustPrice: { type: 'num', required: true },
  UMEtcOutKind: { type: 'int', required: true },
  TrustCustSeq: { type: 'int', required: true },
  LotNo: { type: 'str', required: true, max: 30 },
  SerialNo: { type: 'str', required: true, max: 30 },
  ItemSeq: { type: 'int' },
  UnitSeq: { type: 'int' },
  Qty: { type: 'num' },
  IsInclusedVAT: { type: 'flag' },
  VATRate: { type: 'num' },
  CurAmt: { type: 'num' },
  CurVAT: { type: 'num' },
  DomAmt: { type: 'num' },
  DomVAT: { type: 'num' },
  STDUnitSeq: { type: 'int' },
  STDQty: { type: 'num' },
  WHSeq: { type: 'int' },
  Remark: { type: 'str', max: 500 },
  Price: { type: 'num' },
  PJTSeq: { type: 'int' },
  WBSSeq: { type: 'int' },
  CCtrSeq: { type: 'int' },
  BomOrderSeq: { type: 'int' },
  BomOrderSerl: { type: 'int' },
};

// WRITE_*_KEYS(권위) → FieldSpec[]. 채번/서버키 제외, 메타 누락 시 즉시 throw(fail-loud).
function buildSpecs(
  keys: string[],
  meta: Record<string, { type: FieldSpec['type']; required?: boolean; max?: number }>,
  label: string,
): FieldSpec[] {
  const specs: FieldSpec[] = [];
  for (const key of keys) {
    if (NABEON_SERVER_KEYS.has(key)) continue; // 채번키/서버키 명시 제외
    const m = meta[key];
    if (!m) throw new Error(`[sl-invoice/write] ${label} 화이트리스트 키에 타입 메타 없음: ${key}`);
    specs.push({ key, type: m.type, required: m.required ?? false, max: m.max });
  }
  return specs;
}

const HEADER_FIELDS = buildSpecs(WRITE_HEADER_KEYS, HEADER_META, 'header');
const ITEM_FIELDS = buildSpecs(WRITE_ITEM_KEYS, ITEM_META, 'item');

// 좁힘 규칙 — int≥0 / num≥0 / flag→'1'|'0' / str(max).
//   ★ str: 빈 문자열 ''은 required여도 유효(LotNo/SerialNo NOT NULL nvarchar(30)). null/undefined만 위반.
//   ★ int/num/flag: 빈값(null/undefined/'')은 required면 null(오류신호), optional이면 ''(요소 제거).
//     int/num은 0을 허용한다(UMEtcOutKind/TrustCustSeq/ItemPrice/CustPrice의 0은 정상값).
function coerce(spec: FieldSpec, v: unknown, required: boolean): string | number | null {
  if (Array.isArray(v)) return null;
  if (spec.type === 'str') {
    if (v === null || v === undefined) return required ? null : '';
    const s = String(v);
    return s.length <= (spec.max ?? 200) ? s : null; // ''은 통과(빈 문자열 유효)
  }
  if (v === null || v === undefined || v === '') return required ? null : '';
  if (spec.type === 'int') {
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 ? n : null; // 0 허용
  }
  if (spec.type === 'num') {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    return n >= 0 ? n : null; // 0 허용, 음수만 차단
  }
  return v === '1' || v === 1 ? '1' : '0'; // flag
}

// 화이트리스트 필드만 fresh-out 재구성. required 실패 시 error 문자열 세팅(''=성공).
function rebuild(
  fields: FieldSpec[],
  src: Record<string, unknown>,
  label: string,
): { out: Record<string, unknown>; error: string } {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = src[f.key];
    const v = coerce(f, raw, f.required);
    if (v === null && f.required) {
      // 미공급/빈값과 형식오류를 구분해 안내(빈 문자열은 str에선 유효라 여기 안 옴).
      const missing = raw === null || raw === undefined || raw === '';
      return { out, error: `${label}.${f.key} ${missing ? '필수' : '값 오류'}` };
    }
    if (v !== null) out[f.key] = v;
  }
  return { out, error: '' };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  // 게이트 최우선 — 본문 파싱 이전에 차단(기본 OFF, 미설정/'true' 외 값 전부 403). 빈 body에도 403.
  if (!isInvoiceWriteEnabled()) {
    return res.status(403).json({ ok: false, error: '쓰기 경로가 비활성화되어 있습니다 (INVOICE_WRITE_ENABLED).', code: 'GATE_OFF' });
  }
  const { header, items, userSeq } = req.body ?? {};
  if (typeof header !== 'object' || header === null || Array.isArray(header)) {
    return res.status(400).json({ ok: false, error: 'header 필수(객체)', code: 'BAD_PARAM' });
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > ITEMS_MAX) {
    return res.status(400).json({ ok: false, error: `items 1~${ITEMS_MAX}건`, code: 'BAD_PARAM' });
  }
  const uid = Number(userSeq);
  if (!Number.isInteger(uid) || uid <= 0) {
    return res.status(400).json({ ok: false, error: '담당자(userSeq) 필수', code: 'NO_USER' });
  }
  // §11 ord8 활성게이트 상시 무장 — 헤더 EmpSeq=0이면 창고담당자 통제(_SLGWHStockEmpCheck)가 조용히 OFF.
  //   실 명세서 6287/0 EmpSeq 존재 → 필수화가 현실 계약(헤더 NOT NULL은 아니나 ord8 활성화에 필수).
  const empSeq = Number((header as Record<string, unknown>).EmpSeq);
  if (!Number.isInteger(empSeq) || empSeq <= 0) {
    return res.status(400).json({ ok: false, error: '담당자(EmpSeq)는 필수입니다', code: 'NO_EMP' });
  }
  // fresh-out 재구성: 헤더 1(required 0) + 라인 N(required 6, 화이트리스트만·채번/서버키 미포함)
  const h = rebuild(HEADER_FIELDS, header as Record<string, unknown>, 'header');
  if (h.error) return res.status(400).json({ ok: false, error: h.error, code: 'BAD_PARAM' });
  const cleanItems: Record<string, unknown>[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (typeof it !== 'object' || it === null || Array.isArray(it)) {
      return res.status(400).json({ ok: false, error: `items[${i}] 형식 오류(객체 필요)`, code: 'BAD_PARAM' });
    }
    const r = rebuild(ITEM_FIELDS, it as Record<string, unknown>, `rows[${i}]`);
    if (r.error) return res.status(400).json({ ok: false, error: r.error, code: 'BAD_PARAM' });
    cleanItems.push(r.out);
  }
  try {
    const pool = await getPool();
    const result = await execInvoiceCreateChain(pool, { header: h.out, items: cleanItems }, uid);
    if (!result.ok) {
      return res.status(409).json({ ok: false, error: firstErrorMessage(result.rows), code: 'SP_REJECTED', rows: result.rows });
    }
    return res.status(200).json({ ok: true, invoiceSeq: result.invoiceSeq, invoiceNo: result.invoiceNo, rows: result.rows });
  } catch (e: any) {
    console.error('[sl-invoice/write]', e);
    return res.status(500).json({ ok: false, error: '쓰기 실행 실패 (롤백됨)', code: 'DB_ERROR' });
  }
}

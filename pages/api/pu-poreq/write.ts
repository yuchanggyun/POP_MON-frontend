// POST /api/pu-poreq/write — 화면 1125 구매요청입력(FrmPUORDPOReq) 생성(A) 단일 엔드포인트.
// 게이트: POREQ_WRITE_ENABLED !== 'true' → 403 (체인/게이트는 배포하되 실행 차단, 기본 OFF).
//   ⚠ 라이브 쓰기는 Task 13(.226 격리)에서만. 본 태스크는 403 검증만 가능.
// 보안 경계(WRITE SECURITY BOUNDARY): 클라이언트 header/items에서 화이트리스트 필드만 골라 coerce
//   복사한다(raw spread 금지 — 필드 밀반입 차단). WorkingTag/채번키(POReqSeq/POReqNo/POReqSerl)/
//   서버세팅 컬럼(CompanySeq/LastUserSeq/LastDateTime/IsStop 등)은 담지 않는다 — 실행기가 'A'를 서버강제
//   하고 SP가 채번·감사컬럼을 주입한다. 그 뒤 execPoReqCreateChain(다중블록 봉투+채번 브리지)에 위임.
// 필드 계약 실측: docs/erp-buyreq-web/probes/screen_1125_poreq.md §2.3(헤더)/§2.4(라인).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { execPoReqCreateChain, isPoReqWriteEnabled, firstErrorMessage } from '../../../lib/ksXmlWrite.mjs';

const ITEMS_MAX = 200;

type FieldSpec = { key: string; type: 'int' | 'num' | 'flag' | 'str'; required: boolean; max?: number; gt0?: boolean };

// §2.3 A-INSERT 소비(_SPUORDPOReqSave). 제외: CompanySeq/LastUserSeq/LastDateTime/IsStop/StopEmpSeq/
//   StopDate(SP 하드코딩) + POReqSeq/POReqNo(채번 — 클라값 무시, Check SP가 세팅·실행기가 브리지).
const HEADER_FIELDS: FieldSpec[] = [
  { key: 'SMInOutType', type: 'int', required: true },
  { key: 'UMPOReqType', type: 'int', required: false }, // SP ISNULL 0
  { key: 'ReqDate', type: 'str', required: true, max: 20 }, // YYYYMMDD
  { key: 'DeptSeq', type: 'int', required: true },
  { key: 'EmpSeq', type: 'int', required: true },
  { key: 'Remark', type: 'str', required: false, max: 500 },
  { key: 'IsPJT', type: 'flag', required: false },
];

// §2.4 A-INSERT 소비(_SPUORDPOReqItemSave). 제외: CompanySeq/LastUserSeq/LastDateTime/IsStop/StopDate/
//   StopEmpSeq/StopRemark(SP 주입) + POReqSeq/POReqSerl(채번·브리지 — 실행기가 echo로 스탬프).
const ITEM_FIELDS: FieldSpec[] = [
  { key: 'ItemSeq', type: 'int', required: true },
  { key: 'UnitSeq', type: 'int', required: true },
  { key: 'Qty', type: 'num', required: true, gt0: true },
  // [E2] MakerSeq: NOT NULL이지만 **센티널(0) 컬럼**(.206 878,876/878,957 = 99.99%) → optional 유지.
  //   미공급 시 execPoReqCreateChain의 applyItemSentinelDefaults가 서버기본값 0을 채운다(§11.1).
  { key: 'MakerSeq', type: 'int', required: false },
  // [E2] DelvDate/SMInOutType: NOT NULL이며 **센티널이 없는 업무값** → 필수(400). 지어내기 금지.
  //   · DelvDate = 실납기요청일(.206 분포가 실제 날짜로 산개 — 기본값 개념 없음). JUMP_GRID_COLS에서
  //     editable:true라 점프 그리드에서 입력 가능.
  //   · SMInOutType = 조달구분(8008001 내수 / 8008004 직수입 / 8007001 내자 / 8007002 외자 / Local).
  //     ⚠ **헤더 SMInOutType 상속 금지**(.206 실측): 헤더는 73,474/73,475(99.999%)가 0 = 사실상 미사용
  //     컬럼이라 라인 도메인(8008xxx/8007xxx)과 다르다. 상속하면 라인에 0(무의미, 실데이터 0.15%)을
  //     조용히 쓰게 된다. SP `_SPUORDPOReqItemSave`의 헤더상속 블록(`SET SMInOutType=B.SMInOutType
  //     … WHERE SMInOutType=0`)도 **주석처리된 死코드**라 데스크톱조차 상속하지 않는다(§11.1).
  { key: 'DelvDate', type: 'str', required: true, max: 20 },
  { key: 'SMInOutType', type: 'int', required: true },
  { key: 'Remark', type: 'str', required: false, max: 500 },
  // ★ [E3] 기준단위 케이싱 **비대칭**(`.206` `_TCAServiceDataBlockSQL` 전수감사 실측, §12):
  //   svc 2222 DataBlock2 = `STDUnitSeq`(대문자 STD) + `StdUnitQty`(소문자 Std). 일괄치환 금지.
  //   `.226`은 메타데이터가 다르고(`STDUnitQty`) NOT NULL 제약도 없어 이 결함을 구조적으로 못 잡는다.
  { key: 'STDUnitSeq', type: 'int', required: false },
  { key: 'StdUnitQty', type: 'num', required: false },
  { key: 'PJTSeq', type: 'int', required: false }, // SP ISNULL 0
  { key: 'WBSSeq', type: 'int', required: false },
  { key: 'CurrSeq', type: 'int', required: false },
  { key: 'ExRate', type: 'num', required: false },
  { key: 'Price', type: 'num', required: false },
  { key: 'CurAmt', type: 'num', required: false },
  { key: 'CurVAT', type: 'num', required: false },
  { key: 'DomPrice', type: 'num', required: false },
  { key: 'DomAmt', type: 'num', required: false },
  { key: 'DomVAT', type: 'num', required: false },
  { key: 'IsVAT', type: 'flag', required: false },
  { key: 'BOMSerl', type: 'int', required: false }, // SP ISNULL 0
  { key: 'WHSeq', type: 'int', required: false },
  { key: 'Memo1', type: 'str', required: false, max: 500 },
  { key: 'Memo2', type: 'str', required: false, max: 500 },
  { key: 'Memo3', type: 'str', required: false, max: 500 },
  { key: 'Memo4', type: 'str', required: false, max: 500 },
  { key: 'Memo5', type: 'str', required: false, max: 500 },
  { key: 'Memo6', type: 'str', required: false, max: 500 },
  { key: 'UMinorSeq1', type: 'int', required: false },
  { key: 'UMinorSeq2', type: 'int', required: false },
  { key: 'UMinorSeq3', type: 'int', required: false },
  { key: 'CustSeq', type: 'int', required: false },
  { key: 'PODueDate', type: 'str', required: false, max: 20 },
  { key: 'CCtrSeq', type: 'int', required: false },
  { key: 'SourceType', type: 'int', required: false }, // 점프원천 연결(SourceDailySave 소비)
  { key: 'SourceSeq', type: 'int', required: false },
  { key: 'SourceSerl', type: 'int', required: false },
  // 진행연결(_TCOMSourceDaily) From 키 — Task 16 STEP 0=CASE 2(.226 실측): evdm 점프출력엔
  //   SourceType/SourceSeq/SourceSerl 부재, BomOrderSeq/BomOrderSerl(원천 BOM 오더 키)만 존재.
  //   execPoReqCreateChain의 buildSourceDailyRows가 이를 FromSeq/FromSerl로 사용(ord8 링크행).
  //   ItemSave(ord7) OPENXML WITH엔 없는 필드라 라인블록에 실려도 무해(inert). optional.
  { key: 'BomOrderSeq', type: 'int', required: false },
  { key: 'BomOrderSerl', type: 'int', required: false },
];

// buyreq write.ts와 동일한 좁힘 규칙 — int≥0 / num≥0(gt0면 >0) / flag→'1'|'0' / str(max).
// 빈값은 required면 null(오류신호), optional이면 ''(요소 유지). 잘못된 optional은 null→제외.
function coerce(spec: FieldSpec, v: unknown, required: boolean): string | number | null {
  if (Array.isArray(v)) return null;
  if (v === null || v === undefined || v === '') return required ? null : '';
  if (spec.type === 'int') {
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 ? n : null;
  }
  if (spec.type === 'num') {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    if (spec.gt0 ? n <= 0 : n < 0) return null;
    return n;
  }
  if (spec.type === 'flag') return v === '1' || v === 1 ? '1' : '0';
  const s = String(v);
  return s.length <= (spec.max ?? 200) ? s : null;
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
      // 미공급/빈값과 형식오류를 구분해 안내 — [E2] 업무값 필수(DelvDate/SMInOutType)의 400 사유가
      // "값 오류"로 뭉뚱그려지면 호출자가 원인을 못 찾는다.
      const missing = raw === null || raw === undefined || raw === '';
      return { out, error: `${label}.${f.key} ${missing ? '필수' : '값 오류'}` };
    }
    if (v !== null) out[f.key] = v;
  }
  return { out, error: '' };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  // 게이트 최우선 — 본문 검증 이전에 차단(기본 OFF, 미설정/'true' 외 값 전부 403).
  if (!isPoReqWriteEnabled()) {
    return res.status(403).json({ ok: false, error: '쓰기 경로가 비활성화되어 있습니다 (POREQ_WRITE_ENABLED).', code: 'GATE_OFF' });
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
  // fresh-out 재구성: 헤더 1 + 라인 N (화이트리스트만, WorkingTag/채번키 미포함)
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
    const result = await execPoReqCreateChain(pool, { header: h.out, items: cleanItems }, uid);
    if (!result.ok) {
      return res.status(409).json({ ok: false, error: firstErrorMessage(result.rows), code: 'SP_REJECTED', rows: result.rows });
    }
    return res.status(200).json({ ok: true, poReqSeq: result.poReqSeq, poReqNo: result.poReqNo, rows: result.rows });
  } catch (e: any) {
    console.error('[pu-poreq/write]', e);
    return res.status(500).json({ ok: false, error: '쓰기 실행 실패 (롤백됨)', code: 'DB_ERROR' });
  }
}

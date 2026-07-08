// POST /api/bom-hub-buyreq/write — 화면 2003497 인라인 쓰기 3액션 단일 엔드포인트.
// 게이트: BUYREQ_WRITE_ENABLED !== 'true' → 403 (체인 정의는 배포하되 실행 차단, 기본 OFF).
// 보안 경계: 클라이언트 행에서 액션별 허용 필드만 골라 담고, WorkingTag를 서버가 강제/검증한 뒤
//   Task 8의 execWriteChainCfg에 넘긴다. 필드 밀반입·태그 혼입을 서버 재구성으로 차단한다.
// 액션별 계약 실측: docs/erp-buyreq-web/probes/screen_2003497.md §4.1/§4.2/§4.3.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { execWriteChainCfg, isBuyReqWriteEnabled, firstErrorMessage, BUYREQ_WRITE_CHAINS } from '../../../lib/ksXmlWrite.mjs';

const ROWS_MAX = 500;

type FieldSpec = { key: string; type: 'int' | 'num' | 'flag' | 'str'; required: boolean; max?: number };
// tag: 'U'/'M' = 서버가 전 행에 강제하는 단일 태그. 'PERROW' = 행별 WorkingTag를 allowedTags로 검증.
type ActionSpec = {
  tag: 'U' | 'M' | 'PERROW';
  fields: FieldSpec[];
  allowedTags?: readonly string[]; // PERROW 전용: 허용 WorkingTag 집합
  keyField?: string; // PERROW 전용: tag ∈ {U,D}일 때 필수인 키 필드
};

const ACTION_SPECS: Record<string, ActionSpec> = {
  // §4.1 구매-생산여부저장(evdm_SPDPBOMProcSave) — 태그 'U' 강제(SP가 U만 취급).
  //   키=BomOrderSeq/Serl. 편집필드 14종. 서버세팅 필드(CompanySeq/LastUserSeq/LastDateTime/
  //   IsStopUserSeq)와 미반영 InOutCheck는 SP가 스칼라·GETDATE·CASE로 처리 → 화이트리스트에서 제외.
  procSave: {
    tag: 'U',
    fields: [
      { key: 'BomOrderSeq', type: 'int', required: true },
      { key: 'BomOrderSerl', type: 'int', required: true },
      { key: 'POYn', type: 'flag', required: false },
      { key: 'PDYn', type: 'flag', required: false },
      { key: 'ProcSeq', type: 'int', required: false },
      { key: 'MatYn', type: 'flag', required: false },
      { key: 'AttrMfgSeq', type: 'int', required: false },
      { key: 'PORemark', type: 'str', required: false, max: 500 },
      { key: 'SupplyInfo', type: 'str', required: false, max: 500 },
      { key: 'ConsignedMatYN', type: 'flag', required: false },
      { key: 'ProdItemNo', type: 'str', required: false, max: 100 },
      { key: 'ProcItemNo', type: 'str', required: false, max: 100 },
      { key: 'ParentProcSeq', type: 'int', required: false },
      { key: 'IsStop', type: 'flag', required: false },
      { key: 'MRemark', type: 'str', required: false, max: 500 },
      { key: 'IsStopRemark', type: 'str', required: false, max: 500 },
    ],
  },
  // §4.2 MRP자재집계실행(EVDM_SPDBomHubMRPItemSave) — 태그 'M' 강제(표준 A/U/D 아닌 전용 태그).
  //   소비 필드 2종뿐(BizUnit/OrderInfoSeq, 다중 행). Remark는 죽은 변수 → 제외.
  mrpItemSave: {
    tag: 'M',
    fields: [
      { key: 'BizUnit', type: 'int', required: true },
      { key: 'OrderInfoSeq', type: 'int', required: true },
    ],
  },
  // §4.3 수주정보저장(Check→Save) — 그리드 표준 행별 WorkingTag(A/U/D) 검증 보존.
  //   키=OrderInfoSeq: U/D일 때 필수(UPDATE/DELETE 키), A는 SP 자동채번 → 불필요.
  //   서버세팅(CompanySeq/LastUserSeq/LastDateTime) + 로그전용 미반영(ItemSeq/TopItemNo/CustSeq) 제외.
  orderInfoSave: {
    tag: 'PERROW',
    allowedTags: ['A', 'U', 'D'],
    keyField: 'OrderInfoSeq',
    fields: [
      { key: 'OrderInfoSeq', type: 'int', required: false },
      { key: 'BizUnit', type: 'int', required: false },
      { key: 'SpecSeq', type: 'int', required: false },
      { key: 'ModelSeq', type: 'int', required: false },
      { key: 'SerialNo', type: 'str', required: false, max: 250 },
      { key: 'SalesArea', type: 'str', required: false, max: 200 },
      { key: 'OrderInfo', type: 'str', required: false, max: 500 },
      { key: 'SpecDate', type: 'str', required: false, max: 20 },
      { key: 'TargetDvDate', type: 'str', required: false, max: 20 },
      { key: 'DvDate', type: 'str', required: false, max: 20 },
      { key: 'Qty', type: 'num', required: false },
      { key: 'Certi1', type: 'int', required: false },
      { key: 'Certi2', type: 'int', required: false },
      { key: 'Certi3', type: 'int', required: false },
      { key: 'FileSeq', type: 'int', required: false },
      { key: 'SalesQty', type: 'num', required: false },
      { key: 'MRPYN', type: 'flag', required: false },
      { key: 'Chassis', type: 'str', required: false, max: 100 },
      { key: 'Color1', type: 'str', required: false, max: 100 },
      { key: 'Color2', type: 'str', required: false, max: 100 },
      { key: 'Color3', type: 'str', required: false, max: 100 },
      { key: 'OrderDvDate', type: 'str', required: false, max: 20 },
      { key: 'Remark', type: 'str', required: false, max: 500 },
      { key: 'ProdPlanSeq', type: 'int', required: false },
      { key: 'ProdPlanNo', type: 'str', required: false, max: 100 },
      { key: 'DvSerialNo', type: 'str', required: false, max: 100 },
    ],
  },
};

// MRP write.ts와 동일한 좁힘 규칙 — int≥0 / num≥0 / flag→'1'|'0' / str(max). 빈값은 required면 null(오류신호).
function coerce(spec: FieldSpec, v: unknown, required: boolean): string | number | null {
  if (Array.isArray(v)) return null;
  if (v === null || v === undefined || v === '') return required ? null : '';
  if (spec.type === 'int') {
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 ? n : null;
  }
  if (spec.type === 'num') {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  if (spec.type === 'flag') return v === '1' || v === 1 ? '1' : '0';
  const s = String(v);
  return s.length <= (spec.max ?? 200) ? s : null;
}

// 유효 required 계산: 단일태그 액션은 필드 고정값. PERROW는 키필드=U/D 필수, 삭제행은 키 외 필수해제.
function effectiveRequired(spec: ActionSpec, f: FieldSpec, tag: string): boolean {
  if (spec.tag !== 'PERROW') return f.required;
  if (f.key === spec.keyField) return tag === 'U' || tag === 'D';
  if (tag === 'D') return false;
  return f.required;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  // 게이트 최우선 — 본문 검증 이전에 차단(기본 OFF, 미설정/'true' 외 값 전부 403).
  if (!isBuyReqWriteEnabled()) {
    return res.status(403).json({ ok: false, error: '쓰기 경로가 비활성화되어 있습니다 (BUYREQ_WRITE_ENABLED).', code: 'GATE_OFF' });
  }
  const { action, userSeq, rows } = req.body ?? {};
  const actionKey = String(action);
  const spec = Object.prototype.hasOwnProperty.call(ACTION_SPECS, actionKey) ? ACTION_SPECS[actionKey] : undefined;
  if (!spec) return res.status(400).json({ ok: false, error: '알 수 없는 action', code: 'BAD_PARAM' });
  const uid = Number(userSeq);
  if (!Number.isInteger(uid) || uid <= 0) {
    return res.status(400).json({ ok: false, error: '담당자(userSeq) 필수', code: 'NO_USER' });
  }
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > ROWS_MAX) {
    return res.status(400).json({ ok: false, error: `rows 1~${ROWS_MAX}건`, code: 'BAD_PARAM' });
  }
  // 행 재구성: 허용 필드만 + WorkingTag 서버 강제/검증 (필드 밀반입·태그 혼입 차단)
  const clean: Record<string, unknown>[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (typeof row !== 'object' || row === null || Array.isArray(row)) {
      return res.status(400).json({ ok: false, error: `rows[${i}] 형식 오류(객체 필요)`, code: 'BAD_PARAM' });
    }
    const src = row as Record<string, unknown>;
    let outTag: string;
    if (spec.tag === 'PERROW') {
      const t = typeof src.WorkingTag === 'string' ? src.WorkingTag : String(src.WorkingTag ?? '');
      if (!spec.allowedTags!.includes(t)) {
        return res.status(400).json({ ok: false, error: `rows[${i}].WorkingTag 값 오류(A/U/D)`, code: 'BAD_PARAM' });
      }
      outTag = t;
    } else {
      outTag = spec.tag; // 서버 강제 — 클라이언트가 보낸 WorkingTag는 무시
    }
    const out: Record<string, unknown> = { WorkingTag: outTag };
    for (const f of spec.fields) {
      const req2 = effectiveRequired(spec, f, outTag);
      const v = coerce(f, src[f.key], req2);
      if (v === null && req2) {
        return res.status(400).json({ ok: false, error: `rows[${i}].${f.key} 값 오류`, code: 'BAD_PARAM' });
      }
      if (v !== null) out[f.key] = v;
    }
    clean.push(out);
  }
  try {
    const pool = await getPool();
    const result = await execWriteChainCfg(pool, BUYREQ_WRITE_CHAINS, actionKey, clean, uid);
    if (!result.ok) {
      return res.status(409).json({ ok: false, error: firstErrorMessage(result.rows), code: 'SP_REJECTED', rows: result.rows });
    }
    return res.status(200).json({ ok: true, rows: result.rows });
  } catch (e: any) {
    console.error('[bom-hub-buyreq/write]', e);
    return res.status(500).json({ ok: false, error: '쓰기 실행 실패 (롤백됨)', code: 'DB_ERROR' });
  }
}

// POST /api/bom-hub-mrp/write — 쓰기 5액션 단일 엔드포인트.
// 게이트: MRP_WRITE_ENABLED !== 'true' → 403 (체인 정의는 배포하되 실행 차단).
// 액션별 필드 화이트리스트: DataBlock2가 90필드를 파싱하므로(agent2 §0.1) 허용 필드만 골라 담는다.
// 삭제 체인은 D 아닌 행이 섞이면 PBOM MRPYN까지 해제(agent2 §3/§9) — 서버에서 행 단위 재구성으로 차단.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { execWriteChain, isWriteEnabled, firstErrorMessage } from '../../../lib/ksXmlWrite.mjs';

const ROWS_MAX = 500;

type FieldSpec = { key: string; type: 'int' | 'num' | 'flag' | 'str'; required: boolean; max?: number };
const ACTION_SPECS: Record<string, { tag: 'U' | 'D' | 'A'; fields: FieldSpec[] }> = {
  // 자재집계내역저장 — ItemUpdate 소비: OrderSeq/OrderSerl/FixQty/IsCfm (agent2 §1)
  itemSave: {
    tag: 'U',
    fields: [
      { key: 'OrderSeq', type: 'int', required: true },
      { key: 'OrderSerl', type: 'int', required: true },
      { key: 'FixQty', type: 'num', required: true },
      { key: 'IsCfm', type: 'flag', required: true },
    ],
  },
  // MRP확정저장 — ConCheck(OrderSeq) → MrpCon(OrderSeq/IsCfm/Remark — Remark는 XML값으로 덮어쓰므로 필수 동봉, agent2 §6)
  mrpConfirm: {
    tag: 'U',
    fields: [
      { key: 'OrderSeq', type: 'int', required: true },
      { key: 'IsCfm', type: 'flag', required: true },
      { key: 'Remark', type: 'str', required: false, max: 500 },
    ],
  },
  // MRP생성내역삭제 — InfoCheck(BizUnit/OrderSeq) → InfoUpdate(OrderSeq, 5테이블 DELETE)
  mrpDelete: {
    tag: 'D',
    fields: [
      { key: 'OrderSeq', type: 'int', required: true },
      { key: 'BizUnit', type: 'int', required: true },
    ],
  },
  // 자재집계삭제 — ItemCheck(BizUnit/OrderSeq) → ItemDelete(OrderSeq/OrderSerl)
  itemDelete: {
    tag: 'D',
    fields: [
      { key: 'OrderSeq', type: 'int', required: true },
      { key: 'OrderSerl', type: 'int', required: true },
      { key: 'BizUnit', type: 'int', required: true },
    ],
  },
  // 발주권고량 계산 — StkQtySum 소비: OrderSeq/BizUnit 2개뿐 (agent2 §4). 단일 행만 허용.
  stkQtySum: {
    tag: 'A',
    fields: [
      { key: 'OrderSeq', type: 'int', required: true },
      { key: 'BizUnit', type: 'int', required: true },
    ],
  },
};

function coerce(spec: FieldSpec, v: unknown): string | number | null {
  if (Array.isArray(v)) return null;
  if (v === null || v === undefined || v === '') return spec.required ? null : '';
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

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  if (!isWriteEnabled()) {
    return res.status(403).json({ ok: false, error: '쓰기 경로가 비활성화되어 있습니다 (MRP_WRITE_ENABLED).', code: 'GATE_OFF' });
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
  if (action === 'stkQtySum' && rows.length !== 1) {
    return res.status(400).json({ ok: false, error: '발주권고량 계산은 MRP 1건 단위', code: 'BAD_PARAM' });
  }
  // 행 재구성: 허용 필드만 + WorkingTag 서버 강제 (필드 밀반입·태그 혼입 차단)
  const clean: Record<string, unknown>[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (typeof row !== 'object' || row === null || Array.isArray(row)) {
      return res.status(400).json({ ok: false, error: `rows[${i}] 형식 오류(객체 필요)`, code: 'BAD_PARAM' });
    }
    const out: Record<string, unknown> = { WorkingTag: spec.tag };
    for (const f of spec.fields) {
      const v = coerce(f, (row as Record<string, unknown>)[f.key]);
      if (v === null && f.required) {
        return res.status(400).json({ ok: false, error: `rows[${i}].${f.key} 값 오류`, code: 'BAD_PARAM' });
      }
      if (v !== null) out[f.key] = v;
    }
    clean.push(out);
  }
  try {
    const pool = await getPool();
    const result = await execWriteChain(pool, String(action), clean, uid);
    if (!result.ok) {
      return res.status(409).json({ ok: false, error: firstErrorMessage(result.rows), code: 'SP_REJECTED', rows: result.rows });
    }
    return res.status(200).json({ ok: true, rows: result.rows });
  } catch (e: any) {
    console.error('[bom-hub-mrp/write]', e);
    return res.status(500).json({ ok: false, error: '쓰기 실행 실패 (롤백됨)', code: 'DB_ERROR' });
  }
}

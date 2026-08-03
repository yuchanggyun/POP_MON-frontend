// GET /api/bom-hub-mgmt/ebom?itemNo=&bizUnit=&specSeq=&specSerl=&modelSeq=&serialNo=&orderInfoSeq=&itemSeq=&itemBomRev=&qty=&assetSeq=&isGroupItem=
// EBOM 요약(GetEbom). READ-ONLY. lock 없음(§Context — specs/ebom은 락 불필요).
// 원본: evdm_SPDSummarizedEBOMQuery (T2 신규 웹 사본 evdm_SPDSummarizedEBOMQuery_WEB, pgmSeq=2003430 고정 —
// 기존 등재 키는 pgmSeq=2003393 고정이라 재사용 시 MAXITEMNO 분기가 다른 화면 로직으로 실행된다).
// ⚠ BizUnit은 NVARCHAR(50) 문자열 계약 — 빈값이면 EBOM 전개 CASE가 ELSE로 빠져 결과가 왜곡된다(필수 검증).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryEbom } from '../../../lib/bomHubMgmt.mjs';
import { assertGet, noStore, sendError } from './_shared';

function str(v: unknown): string {
  return String(Array.isArray(v) ? v[0] : v ?? '');
}
function toIntOr0(v: unknown): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  try {
    const bizUnit = str(req.query.bizUnit).trim();
    const itemNo = str(req.query.itemNo).trim();
    if (!bizUnit || !itemNo) {
      return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: 'bizUnit/itemNo 필요' });
    }
    const t0 = Date.now();
    const rows = await queryEbom(await getPool(), {
      bizUnit,
      itemNo,
      itemSeq: toIntOr0(req.query.itemSeq),
      itemBomRev: str(req.query.itemBomRev),
      qty: Number(req.query.qty) || 0,
      assetSeq: toIntOr0(req.query.assetSeq),
      isGroupItem: str(req.query.isGroupItem) === '1' ? '1' : '0',
      serialNo: str(req.query.serialNo),
      specSeq: toIntOr0(req.query.specSeq),
      specSerl: toIntOr0(req.query.specSerl),
      modelSeq: toIntOr0(req.query.modelSeq),
      orderInfoSeq: toIntOr0(req.query.orderInfoSeq),
    });
    return res.json({ ok: true, data: { rows }, meta: { elapsedMs: Date.now() - t0, rowCount: rows.length } });
  } catch (e) { return sendError(res, e); }
}

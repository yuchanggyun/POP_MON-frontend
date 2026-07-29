// POST /api/mat-out/req-save — 자재출고요청입력(추가)_evdm (2002642) 저장.
//
// ⛔ 게이트 기본 OFF (`MATOUT_REQ_WRITE_ENABLED`). 켜기 전 필수:
//    ① `.71` 선행 통제 성공  ② NET-ZERO(A→U→D 원복) 증적  ③ 사장 결재
//    운영 선행 통제는 금지 — SCM 출장검사(2000061)가 그 순서를 건너뛰어 운영 DB 에 잔재를 남겼다.
//
// 조회 라우트(`[kind].ts`)와 **파일을 분리**한다. 같은 파일에 두면 GET 전용 방어선이 흐려진다.
// 계약: docs/erp-matout-web/probes/matout_write_contract.md
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { execMatOutReqSave, isMatOutReqWriteEnabled } from '../../../lib/matOutReqWrite.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  }

  // 게이트를 라우트에서 한 번 더 본다 — 실행기 안에서도 보지만(이중 차단),
  // 여기서 막으면 요청 본문이 DB 커넥션 근처에도 가지 않는다.
  if (!isMatOutReqWriteEnabled()) {
    return res.status(403).json({
      ok: false,
      error: '자재출고요청 저장이 비활성화되어 있습니다 (MATOUT_REQ_WRITE_ENABLED).',
      code: 'GATE_OFF',
    });
  }

  const { header, goods, items, userSeq } = (req.body ?? {}) as Record<string, any>;
  if (!header || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ ok: false, error: 'header 와 items 는 필수입니다', code: 'PARAM' });
  }
  if (!Number.isInteger(userSeq) || userSeq <= 0) {
    // 로그인 사원 없이 저장하면 LastUserSeq 가 0 인 전표가 생겨 추적이 끊긴다.
    return res.status(400).json({ ok: false, error: 'userSeq 는 양의 정수 필수', code: 'PARAM' });
  }

  try {
    const pool = await getPool();
    const out = await execMatOutReqSave(pool, { header, goods, items }, userSeq);
    if (!out.ok) {
      // SP 가 Status!=0 을 돌려준 경우 — 이미 롤백됐다. 원문 메시지를 그대로 전달한다.
      return res.status(409).json({ ok: false, error: '저장 검증 실패', code: 'SP_STATUS', rows: out.rows });
    }
    return res.status(200).json({ ok: true, data: { outReqSeq: out.outReqSeq, outReqNo: out.outReqNo } });
  } catch (e: any) {
    const msg = String(e?.message ?? '');
    if (/MATOUT_REQ_WRITE_ENABLED/.test(msg)) {
      return res.status(403).json({ ok: false, error: msg, code: 'GATE_OFF' });
    }
    if (/필수|미확정|채번 실패/.test(msg)) {
      return res.status(400).json({ ok: false, error: msg, code: 'PARAM' });
    }
    // ★ 롤백 실패는 운영 데이터에 잔재가 남았을 수 있다는 뜻이다 — 삼키지 않고 응답에 드러낸다(R-30).
    if (e?.rollbackFailed) {
      console.error('[mat-out/req-save] ROLLBACK FAILED', e);
      return res.status(500).json({
        ok: false, error: '저장 실패 + 롤백 실패 — 데이터 확인이 필요합니다', code: 'ROLLBACK_FAILED',
      });
    }
    console.error('[mat-out/req-save]', e);
    return res.status(500).json({ ok: false, error: '자재출고요청 저장 실패', code: 'DB' });
  }
}

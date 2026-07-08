// BOMHub MRP 쓰기 체인 — 원화면 K-WF(체크→본처리, TransactionType 143001/143002) 재현.
// POPNEW pop-work-entry.write.util.ts 패턴 이식 (2026-07-06 검증 완료본).
// 체인/SP 계약 실측: docs/erp-mrp-web/probes/agent2_write_sps.md, agent4_control_events.md §5.
// 게이트: MRP_WRITE_ENABLED === 'true' 일 때만 execWriteChain 실행 가능.
import { sql } from './db.mjs';
import { escapeXml } from './ksXml.mjs';

export const MRP_PGM_SEQ = 2003695;
/** _SCAOpenXmlToTemp가 DataBlock2 스키마를 찾는 서비스 (쓰기 SP 10종 전원 소속 — agent2 §0.1) */
export const MRP_WRITE_SERVICE_SEQ = 2003182;

/**
 * 쓰기 체인 정의 — 원화면 KWF 실측 (agent4 §5.1).
 * 2003183.M6 MRP확정   : ConCheck(143001) → MrpCon(143002)
 * 2003183.M4 생성내역삭제: InfoCheck → InfoUpdate(5테이블 DELETE + PBOM MRPYN 해제)
 * 2003183.M8 자재집계삭제: ItemCheck → ItemDelete(3테이블 DELETE + MRPYN 해제)
 * 2003182.M13 집계저장  : ItemUpdate 단독 (FixQty 배분 + 행별 IsCfm/IsCfmUser)
 * 2003182.M29 권고량계산: StkQtySum 단독 (미확정 행 수량 재계산 — 결과 recordset 없음)
 */
export const MRP_WRITE_CHAINS = {
  itemSave: [{ sp: 'EVDM_SPDBomHubMRPItemUpdate', input: 'original' }],
  mrpConfirm: [
    { sp: 'EVDM_SPDBomHubMRPItemMrpConCheck', input: 'original' },
    { sp: 'EVDM_SPDBomHubMRPItemMrpCon', input: 'previous' },
  ],
  mrpDelete: [
    { sp: 'EVDM_SPDBomHubMRPInfoCheck', input: 'original' },
    { sp: 'EVDM_SPDBomHubMRPInfoUpdate', input: 'previous' },
  ],
  itemDelete: [
    { sp: 'EVDM_SPDBomHubMRPItemCheck', input: 'original' },
    { sp: 'EVDM_SPDBomHubMRPItemDelete', input: 'previous' },
  ],
  stkQtySum: [{ sp: 'EVDM_SPDBomHubMRPItemStkQtySum', input: 'original' }],
};

/** 쓰기 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용) */
export const MRP_WRITE_SP_WHITELIST = new Set(
  Object.values(MRP_WRITE_CHAINS).flatMap((chain) => chain.map((s) => s.sp)),
);

/** env 게이트 — 미설정/그 외 값 전부 차단 */
export function isWriteEnabled() {
  return process.env.MRP_WRITE_ENABLED === 'true';
}

/**
 * DataBlock2 행 직렬화 — _SCAOpenXmlToTemp CommonHeader(WorkingTag, IDX_NO, DataSeq,
 * Selected, Status, Result, ROW_IDX)를 행마다 채운다. null/undefined는 요소 생략(NULL 매핑).
 */
export function buildWriteEnvelope(rows) {
  const blocks = rows.map((row, i) => {
    const merged = {
      WorkingTag: 'A', IDX_NO: i + 1, DataSeq: i + 1,
      Selected: 1, Status: 0, Result: '', ROW_IDX: i,
      ...row,
    };
    const inner = Object.entries(merged)
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
      .join('');
    return `<DataBlock2>${inner}</DataBlock2>`;
  });
  return `<ROOT>${blocks.join('')}</ROOT>`;
}

/** SP 결과 행을 다음 SP 입력 행으로 변환 — Date→YYYYMMDD(로컬), null 제거 */
export function recordsToRows(records) {
  return records.map((r) => {
    const out = {};
    for (const [k, v] of Object.entries(r)) {
      if (v === null || v === undefined) continue;
      if (v instanceof Date) {
        const y = v.getFullYear();
        const m = String(v.getMonth() + 1).padStart(2, '0');
        const d = String(v.getDate()).padStart(2, '0');
        out[k] = `${y}${m}${d}`;
      } else if (typeof v === 'number' || typeof v === 'string') {
        out[k] = v;
      } else {
        out[k] = String(v);
      }
    }
    return out;
  });
}

/** Status != 0 행 존재 여부 (실패 판정) */
export function hasErrorRows(rows) {
  return rows.some((r) => Number(r.Status ?? 0) !== 0);
}

/** 첫 실패 행의 Result 메시지 (없으면 기본 문구) */
export function firstErrorMessage(rows) {
  const bad = rows.find((r) => Number(r.Status ?? 0) !== 0);
  return bad?.Result || '저장이 거부되었습니다 (원인 미상 — Status≠0).';
}

/**
 * 쓰기 체인 실행 — 전 단계를 단일 트랜잭션으로 감싸고(원화면 143001/143002 재현),
 * 어느 단계든 Status≠0 행이 나오면 ROLLBACK 후 해당 행(메시지)을 반환.
 * 주의: StkQtySum·InfoUpdate 성공 경로는 빈/무 recordset (agent2 §4/§9) — 성공으로 처리.
 */
export async function execWriteChain(pool, chainKey, rows, userSeq) {
  if (!isWriteEnabled()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (MRP_WRITE_ENABLED).');
  }
  const chain = MRP_WRITE_CHAINS[chainKey];
  if (!chain) throw new Error(`알 수 없는 쓰기 액션: ${chainKey}`);
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    const originalXml = buildWriteEnvelope(rows);
    let prevRows = rows;
    let lastRows = [];
    for (const step of chain) {
      if (!MRP_WRITE_SP_WHITELIST.has(step.sp)) {
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }
      const xml = step.input === 'original' ? originalXml : buildWriteEnvelope(prevRows);
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, MRP_WRITE_SERVICE_SEQ);
      req.input('WorkingTag', sql.NVarChar(10), '');
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, MRP_PGM_SEQ);
      const started = Date.now();
      const result = await req.execute(step.sp);
      const records = result.recordset ?? [];
      console.log(`[mrp-write] ${chainKey}/${step.sp} ${Date.now() - started}ms rows=${records.length}`);
      lastRows = records;
      if (hasErrorRows(records)) {
        await tx.rollback();
        console.warn(`[mrp-write] ${chainKey}/${step.sp} rolled back (Status != 0)`);
        return { ok: false, rows: records };
      }
      prevRows = recordsToRows(records);
      if (prevRows.length === 0) {
        const isLastStep = step === chain[chain.length - 1];
        if (!isLastStep) {
          // Check SP는 입력 행을 그대로 echo한다 (SELECT * FROM #temp — agent2 §2 ItemCheck/
          // §5 MrpConCheck/§8 InfoCheck). 따라서 입력이 비어있지 않은 한 여기 도달 불가(오늘
          // 기준 unreachable) — 향후 SP 변경으로 Check가 빈 recordset을 반환하게 되면
          // silent-success(빈 결과인 채 commit) 대신 롤백되도록 하는 방어 가드.
          throw new Error(`쓰기 체인 이상: ${step.sp} 결과 0행 — 후속 단계 미실행 (롤백)`);
        }
        break; // 마지막 단계의 빈/무 recordset(StkQtySum·InfoUpdate 성공경로)은 정상 완료
      }
    }
    await tx.commit();
    return { ok: true, rows: lastRows };
  } catch (err) {
    try { await tx.rollback(); } catch { /* begin 실패/이미 롤백 무시 */ }
    throw err;
  }
}

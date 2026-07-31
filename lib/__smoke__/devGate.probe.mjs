// DEV_ONLY 게이트 라이브 실증 — 같은 코드가 운영에서는 거부되고 개발에서만 실행되는가.
//
// 실행:
//   운영 컨텍스트 (거부 확인)  : node lib/__smoke__/devGate.probe.mjs
//   개발 컨텍스트 (실행 확인)  : .env.dev71.local 을 주입한 뒤 import (아래 참고)
//
// ⚠ **개발 컨텍스트에서 돌리면 개발 DB 의 실테이블이 실제로 바뀐다.**
//   대상 SP 가 캐시 테이블을 DELETE+INSERT 하는 구조이기 때문이며, 그것이 정상 동작이다.
//   운영 컨텍스트에서는 assertWhitelisted 가 막으므로 아무 일도 일어나지 않는다 — 그것을 여기서 증명한다.
//
// 실측 (2026-07-31):
//   운영 .206 → 거부 / Evdm_TPDSpecOrderInfoItem 132,702 → 132,702 (delta 0)
//   개발 .71  → 실행 214행 / Evdm_TPDSpecOrderInfoItem 15,679 → 15,891 (delta +212)
//   ⇒ delta 가 이 SP 의 쓰기를 증명하고, 운영이 그로부터 보호됨을 동시에 보인다.
import { getPool } from '../db.mjs';
import { execQuerySp, isDevDb } from '../ksXml.mjs';

const SP = 'EVDM_SPDSpecOrderInfoItemQuery';   // 실테이블 DELETE+INSERT, 4화면 공유
const TABLE = 'Evdm_TPDSpecOrderInfoItem';
const IN = { BizUnit: 2, SpecSeq: 2002041, ModelSeq: 0, SerialNo: '', OrderInfoSeq: 23, ProdPlanSeq: 0, ProdPlanNo: '' };

const pool = await getPool();
console.log(`DB=${process.env.DB_HOST}/${process.env.DB_NAME}  isDevDb=${isDevDb()}`);
const cnt = async () => (await pool.request().query(`SELECT COUNT(*) n FROM dbo.${TABLE} WITH(NOLOCK)`)).recordset[0].n;
const before = await cnt();

let verdict;
try {
  const rows = await execQuerySp(pool, SP, IN, { timeoutMs: 120000 });
  const after = await cnt();
  verdict = { mode: 'executed', rows: rows.length, before, after, delta: after - before };
  console.log(`  실행됨 → ${rows.length}행 / ${TABLE} ${before} → ${after} (delta ${after - before})`);
} catch (e) {
  const after = await cnt();
  verdict = { mode: 'rejected', before, after, delta: after - before, error: e.message.slice(0, 120) };
  console.log(`  거부됨 → ${e.message.slice(0, 120)}`);
  console.log(`  ${TABLE} ${before} → ${after} (delta ${after - before})`);
}

// 계약: 운영이면 반드시 거부 + delta 0 / 개발이면 실행 가능
const dev = isDevDb();
const ok = dev ? verdict.mode === 'executed' : (verdict.mode === 'rejected' && verdict.delta === 0);
console.log(ok ? 'PASS — 게이트가 이 환경에서 의도대로 동작한다'
               : `FAIL — ${dev ? '개발인데 거부됐다' : '운영인데 실행되었거나 실테이블이 변했다'}`);
process.exit(ok ? 0 : 1);

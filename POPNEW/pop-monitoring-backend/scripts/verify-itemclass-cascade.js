// node scripts/verify-itemclass-cascade.js — fetchItemClasses M/S 수정 검증 (.206 읽기전용)
require('dotenv').config();
const sql = require('mssql');

// wh-stock.proc.repository.ts 의 최종 SQL 과 동일 (문자 그대로)
const Q = {
  S: `SELECT DISTINCT C.MinorSeq AS Seq, C.MinorName AS Name
        FROM _TDAUMinorValue D WITH(NOLOCK)
        JOIN _TDAUMinor C WITH(NOLOCK) ON C.MinorSeq = D.MinorSeq AND D.CompanySeq = C.CompanySeq AND C.IsUse = '1'
       WHERE D.CompanySeq = 1 AND D.Serl IN (1001, 2001) AND D.ValueSeq > 0
         AND ( @parentSeq = 0 OR D.ValueSeq = @parentSeq )
       ORDER BY C.MinorName`,
  M: `SELECT DISTINCT E.MinorSeq AS Seq, E.MinorName AS Name
        FROM _TDAUMinorValue F WITH(NOLOCK)
        JOIN _TDAUMinor E WITH(NOLOCK) ON E.MinorSeq = F.MinorSeq AND F.CompanySeq = E.CompanySeq AND E.IsUse = '1'
       WHERE F.CompanySeq = 1 AND F.Serl = 2001 AND F.ValueSeq > 0
         AND ( @parentSeq = 0 OR F.ValueSeq = @parentSeq )
       ORDER BY E.MinorName`,
  L: `SELECT DISTINCT G.MinorSeq AS Seq, G.MinorName AS Name
        FROM _TDAUMinorValue F WITH(NOLOCK)
        JOIN _TDAUMinor G WITH(NOLOCK) ON F.ValueSeq = G.MinorSeq AND F.CompanySeq = G.CompanySeq AND G.IsUse = '1'
       WHERE F.CompanySeq = 1 AND F.Serl = 2001
       ORDER BY G.MinorName`,
};

async function run(pool, level, parentSeq) {
  const r = await pool.request().input('parentSeq', sql.Int, parentSeq).query(Q[level]);
  return r.recordset;
}

async function main() {
  const pool = await sql.connect({
    server: process.env.MSSQL_HOST, port: +process.env.MSSQL_PORT,
    database: process.env.MSSQL_DB, user: process.env.MSSQL_USER,
    password: process.env.MSSQL_PASSWORD,
    options: { encrypt: false, trustServerCertificate: true },
  });
  try {
    // 검증 1: L parentSeq=0 (회귀 없음, 기대 175)
    const l0 = await run(pool, 'L', 0);
    console.log(`[1] L parentSeq=0 → ${l0.length} (기대 175)`);

    // 검증 2: M parentSeq=2005165 (버그 수정, 기대 13)
    const m2005165 = await run(pool, 'M', 2005165);
    console.log(`[2] M parentSeq=2005165 → ${m2005165.length} (기대 13)`);
    console.log('    자식 M 목록:');
    m2005165.forEach((row) => console.log(`      seq=${row.Seq}  name=${String(row.Name).trim()}`));

    // 검증 3: M parentSeq=0, S parentSeq=0 (다수)
    const m0 = await run(pool, 'M', 0);
    const s0 = await run(pool, 'S', 0);
    console.log(`[3] M parentSeq=0 → ${m0.length} (기대 수백), S parentSeq=0 → ${s0.length} (기대 수천)`);

    // 검증 4: 중→소 연동. 2005165 의 13 자식은 실측상 리프(자식 0)이므로,
    //         실존 3레벨 체인(L=2003004 → M=2002001 → S)으로 카스케이드 동작을 실증한다.
    const s_leaf = await run(pool, 'S', m2005165[0].Seq);
    console.log(`[4a] S parentSeq=${m2005165[0].Seq} (${String(m2005165[0].Name).trim()}, 2005165의 자식=리프) → ${s_leaf.length} (예상 0: 이 노드는 소분류 자체=리프)`);
    const mUnderL = await run(pool, 'M', 2003004);
    console.log(`[4b] M parentSeq=2003004 → ${mUnderL.length}, 2002001 포함? ${mUnderL.some((r) => r.Seq === 2002001)} (대→중 연동)`);
    const s_real = await run(pool, 'S', 2002001);
    console.log(`[4c] S parentSeq=2002001 → ${s_real.length} (≥1: 중→소 연동 동작 실증)`);
    console.log('     소분류 샘플(최대 5):');
    s_real.slice(0, 5).forEach((row) => console.log(`       seq=${row.Seq}  name=${String(row.Name).trim()}`));
  } finally {
    await pool.close();
  }
}
main().catch((e) => { console.error('[FAIL]', e.message); process.exit(1); });

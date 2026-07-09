// node scripts/explore-itemclass-tree.js — UMinorValue 계층 구조 실측 조사 (.206 읽기전용)
require('dotenv').config();
const sql = require('mssql');

async function q(pool, text, params = {}) {
  const req = pool.request();
  Object.entries(params).forEach(([k, v]) => req.input(k, sql.Int, v));
  return (await req.query(text)).recordset;
}

async function main() {
  const pool = await sql.connect({
    server: process.env.MSSQL_HOST, port: +process.env.MSSQL_PORT,
    database: process.env.MSSQL_DB, user: process.env.MSSQL_USER,
    password: process.env.MSSQL_PASSWORD,
    options: { encrypt: false, trustServerCertificate: true },
  });
  try {
    // A. 2005165 이 스스로 부모를 갖는가? (즉 진짜 대분류인지 중분류인지)
    const parentOf2005165 = await q(pool,
      `SELECT Serl, MinorSeq, ValueSeq FROM _TDAUMinorValue WITH(NOLOCK)
        WHERE CompanySeq=1 AND MinorSeq=2005165 AND ValueSeq>0`);
    console.log('A. 2005165 의 부모링크(MinorSeq=2005165):', JSON.stringify(parentOf2005165));

    // B. 진짜 3레벨 체인 찾기: 부모P가 있고(P는 ValueSeq로 등장), P의 자식C도 다시 부모로 등장(C가 ValueSeq)
    //    => L(gp) -> M(p) -> S(c) 실존 예시
    const threeLevel = await q(pool,
      `SELECT TOP 5 gpF.ValueSeq AS Lseq, gpF.MinorSeq AS Mseq, cF.MinorSeq AS Sseq
         FROM _TDAUMinorValue gpF WITH(NOLOCK)                       -- M->L (Serl=2001)
         JOIN _TDAUMinorValue cF  WITH(NOLOCK) ON cF.CompanySeq=gpF.CompanySeq
                AND cF.ValueSeq = gpF.MinorSeq AND cF.Serl IN (1001,2001) AND cF.ValueSeq>0  -- S->M
        WHERE gpF.CompanySeq=1 AND gpF.Serl=2001 AND gpF.ValueSeq>0`);
    console.log('B. 3레벨 체인 샘플(L->M->S):', JSON.stringify(threeLevel));

    // C. B의 첫 M 을 parentSeq로 하는 S 쿼리(코드와 동일)로 검증
    if (threeLevel.length > 0) {
      const midM = threeLevel[0].Mseq;
      const Lof = threeLevel[0].Lseq;
      const sChild = await q(pool,
        `SELECT DISTINCT C.MinorSeq AS Seq, C.MinorName AS Name
           FROM _TDAUMinorValue D WITH(NOLOCK)
           JOIN _TDAUMinor C WITH(NOLOCK) ON C.MinorSeq = D.MinorSeq AND D.CompanySeq = C.CompanySeq AND C.IsUse = '1'
          WHERE D.CompanySeq = 1 AND D.Serl IN (1001, 2001) AND D.ValueSeq > 0
            AND ( @parentSeq = 0 OR D.ValueSeq = @parentSeq )
          ORDER BY C.MinorName`, { parentSeq: midM });
      console.log(`C. 실존 M=${midM}(부모 L=${Lof}) 에 대한 S쿼리 → ${sChild.length}개`);
      sChild.slice(0, 5).forEach((r) => console.log(`     seq=${r.Seq} name=${String(r.Name).trim()}`));

      // C2. 그 L 을 M 콤보로 넣었을 때 midM 이 나오는지(대->중 연동)
      const mUnderL = await q(pool,
        `SELECT DISTINCT E.MinorSeq AS Seq, E.MinorName AS Name
           FROM _TDAUMinorValue F WITH(NOLOCK)
           JOIN _TDAUMinor E WITH(NOLOCK) ON E.MinorSeq = F.MinorSeq AND F.CompanySeq = E.CompanySeq AND E.IsUse = '1'
          WHERE F.CompanySeq = 1 AND F.Serl = 2001 AND F.ValueSeq > 0
            AND ( @parentSeq = 0 OR F.ValueSeq = @parentSeq )
          ORDER BY E.MinorName`, { parentSeq: Lof });
      const has = mUnderL.some((r) => r.Seq === midM);
      console.log(`C2. L=${Lof} 의 M콤보 ${mUnderL.length}개, midM=${midM} 포함? ${has}`);
    }

    // D. IsUse 필터로 인한 소실 여부: 2005165 자식 13개 중 소분류가 IsUse<>'1' 로 빠졌나?
    const rawChildrenOfM = await q(pool,
      `SELECT D.MinorSeq AS Sseq, mn.MinorName, mn.IsUse
         FROM _TDAUMinorValue D WITH(NOLOCK)
         LEFT JOIN _TDAUMinor mn WITH(NOLOCK) ON mn.CompanySeq=D.CompanySeq AND mn.MinorSeq=D.MinorSeq
        WHERE D.CompanySeq=1 AND D.Serl IN (1001,2001) AND D.ValueSeq=200411466`);
    console.log('D. M=200411466(DDWB0204) 의 원시 자식(IsUse무관):', JSON.stringify(rawChildrenOfM));
  } finally {
    await pool.close();
  }
}
main().catch((e) => { console.error('[FAIL]', e.message); process.exit(1); });

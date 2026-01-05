import type { NextApiRequest, NextApiResponse } from 'next';
import sql from 'mssql';

const cfg: sql.config = {
    user: process.env.DB_USER,
    password: process.env.DB_PW,
    server: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME,
    options: {
        encrypt: false,
        trustServerCertificate: true,
        port: Number(process.env.DB_PORT || 1433),
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
};

let poolPromise: Promise<sql.ConnectionPool> | null = null;
async function getPool() {
    if (!poolPromise) {
        // 연결 에러를 잡아서 반드시 JSON으로 답을 줄 수 있게 함
        poolPromise = new sql.ConnectionPool(cfg).connect().catch((e) => {
            poolPromise = null;
            throw e;
        });
    }
    return poolPromise;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    try {
        const factUnit = Number(req.query.factUnit ?? 0) || 0;

        const xml =
            `<ROOT><DataBlock1>
         <WorkingTag>A</WorkingTag><IDX_NO>1</IDX_NO><Status>0</Status>
         <DataSeq>1</DataSeq><Selected>1</Selected><TABLE_NAME>DataBlock1</TABLE_NAME>
         <IsChangedMst>0</IsChangedMst><FactUnit>${factUnit}</FactUnit>
       </DataBlock1></ROOT>`;

        const pool = await getPool();

        const r = await pool.request()
            .input('xmlDocument', sql.NVarChar(sql.MAX), xml)
            .input('xmlFlags', sql.Int, 2)
            .input('ServiceSeq', sql.Int, 0)
            .input('WorkingTag', sql.NVarChar(10), '')
            .input('CompanySeq', sql.Int, 1)
            .input('LanguageSeq', sql.Int, 1)
            .input('UserSeq', sql.Int, 0)
            .input('PgmSeq', sql.Int, 0)
            .execute('evdm_TPDPOPDailyWorkProcDailyWorkingQueryAT');

        // SP가 여러 resultset을 줄 수 있으므로 안전하게 꺼냄
        const rows = r.recordsets?.[0] ?? r.recordset ?? [];
        res.status(200).json(rows);
    } catch (e: any) {
        // 여기서 꼭 JSON으로 내려줘야 프런트에서 '<' 파서 에러가 사라집니다.
        console.error('[today-grid API error]', e);
        res.status(500).json({
            ok: false,
            message: e?.message || String(e),
            name: e?.name,
            code: e?.code,
        });
    }
}

// pages/api/live-grid.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import sql from 'mssql';

/** ── DB 연결 풀 캐시 (핫리로드 대응) ───────────────────────────── */
let cachedPool: sql.ConnectionPool | null = null;

async function getPool() {
    if (cachedPool && cachedPool.connected) return cachedPool;

    const rawHost = process.env.DB_HOST || '127.0.0.1';
    let server = rawHost;
    let port: number | undefined;
    let instanceName: string | undefined;

    // host\instance 형식 파싱
    if (rawHost.includes('\\')) {
        const [h, inst] = rawHost.split('\\');
        server = h;
        instanceName = inst;
    } 
    // host:port 형식 파싱 (instance보다 우선순위 낮음)
    else if (rawHost.includes(':')) {
        const [h, p] = rawHost.split(':');
        server = h;
        port = Number(p) || undefined;
    }

    // 환경변수에서 포트 우선 적용
    const envPort = process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined;
    port = envPort || port;

    const config: sql.config = {
        user: process.env.DB_USER,
        password: process.env.DB_PW,
        server, // 파싱된 server 사용 (수정된 부분!)
        database: process.env.DB_NAME,
        options: {
            encrypt: false,
            trustServerCertificate: true,
            instanceName,
            // options.port 제거 (중복 방지)
            port: Number(process.env.DB_PORT || 1433),
        },
        pool: { 
            max: 10, 
            min: 0, 
            idleTimeoutMillis: 30000 
        },
    };

    try {
        cachedPool = await new sql.ConnectionPool(config).connect();
        console.log('[DB] Connection pool created successfully');
        return cachedPool;
    } catch (error) {
        console.error('[DB Connection Error]', error);
        cachedPool = null; // 실패 시 캐시 초기화
        throw error;
    }
}

/** ── XML 빌더: FactUnit만 바꿔서 SP 그대로 호출 ───────────────── */
function buildXml(factUnit: number): string {
    // XSS 방지를 위한 숫자 검증
    if (!Number.isInteger(factUnit) || factUnit < 0) {
        throw new Error('Invalid FactUnit value');
    }

    return `
<ROOT>
  <DataBlock1>
    <WorkingTag>A</WorkingTag>
    <IDX_NO>1</IDX_NO>
    <Status>0</Status>
    <DataSeq>1</DataSeq>
    <Selected>1</Selected>
    <TABLE_NAME>DataBlock1</TABLE_NAME>
    <IsChangedMst>0</IsChangedMst>
    <FactUnit>${factUnit}</FactUnit>
  </DataBlock1>
</ROOT>`.trim();
}

/** ── API ─────────────────────────────────────────────────────── */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // FactUnit 파라미터 검증
    const factUnitParam = req.query.factUnit as string | undefined;
    const factUnit = factUnitParam ? Number(factUnitParam) : 2;

    if (!Number.isInteger(factUnit) || factUnit < 0) {
        return res.status(400).json({ 
            error: 'Invalid factUnit parameter. Must be a positive integer.' 
        });
    }

    try {
        const xml = buildXml(factUnit);
        const pool = await getPool();

        const result = await pool
            .request()
            .input('xmlDocument', sql.NVarChar(sql.MAX), xml)
            .input('xmlFlags', sql.Int, 2)
            .input('ServiceSeq', sql.Int, 2003284)
            .input('WorkingTag', sql.NVarChar(10), '')
            .input('CompanySeq', sql.Int, 1)
            .input('LanguageSeq', sql.Int, 1)
            .input('UserSeq', sql.Int, 603)
            .input('PgmSeq', sql.Int, 2003817)
            .execute('evdm_TPDPOPLiveWorkStatusQuery');

        const rows = result?.recordset ?? [];
        return res.status(200).json(rows);
    } catch (err: any) {
        console.error('[live-grid] error:', err);
        
        // 더 구체적인 에러 응답
        const statusCode = err.code === 'ECONNREFUSED' ? 503 : 500;
        return res.status(statusCode).json({ 
            error: 'Database query failed',
            message: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
}

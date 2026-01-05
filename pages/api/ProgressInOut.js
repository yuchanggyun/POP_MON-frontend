// pages/api/live-grid.js
import sql from 'mssql';

/** ── DB 연결 풀 캐시 (핫리로드 대응) ───────────────────────────── */
let cachedPool = null;

async function getPool() {
    if (cachedPool && cachedPool.connected) return cachedPool;

    const rawHost = process.env.DB_HOST || '127.0.0.1';
    let server = rawHost;
    let port = undefined;
    let instanceName = undefined;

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

    const config = {
        user: process.env.DB_USER,
        password: process.env.DB_PW,
        server,
        database: process.env.DB_NAME,
        port,
        options: {
            encrypt: false,
            trustServerCertificate: true,
            instanceName,
        },
        pool: {
            max: 10,
            min: 0,
            idleTimeoutMillis: 30000
        },
        requestTimeout: 60000, // 쿼리 타임아웃 60초
    };

    try {
        cachedPool = await new sql.ConnectionPool(config).connect();
        console.log('[DB] Connection pool created successfully');
        return cachedPool;
    } catch (error) {
        console.error('[DB Connection Error]', error);
        cachedPool = null;
        throw error;
    }
}

/** ── SQL 쿼리 ────────────────────────────────────────────────── */
const PRODUCTION_QUERY = `
SET DATEFIRST 1;  -- Monday=1 ... Sunday=7 (주말: 6,7)

;WITH Base AS
(
    SELECT
        A.CompanySeq,
        A.ProdPlanSeq,
        A.ItemSName,
        POP.SerialNo,
        A.ProcTypeSeq,
        PT.ProcTypeName,
        A.ProcSeq,         -- = WorkSeq
        PP.ProcName,
        A.WorkSerl,

        CONVERT(DATETIME,
            STUFF(STUFF(A.WorkingDate, 5, 0, '-'), 8, 0, '-') + ' ' +
            CASE WHEN LEN(A.WorkingHourFr) = 4 THEN STUFF(A.WorkingHourFr, 3, 0, ':')
                 ELSE A.WorkingHourFr END
        ) AS InDt,

        CONVERT(DATETIME,
            STUFF(STUFF(A.WorkingDate, 5, 0, '-'), 8, 0, '-') + ' ' +
            CASE WHEN LEN(A.WorkingHourTo) = 4 THEN STUFF(A.WorkingHourTo, 3, 0, ':')
                 ELSE A.WorkingHourTo END
        ) AS OutDt
    FROM evdm_TPDIndivisualDailyPOPWork AS A
    JOIN EVDM_TPDPOPProcType AS PT
      ON A.CompanySeq  = PT.CompanySeq
     AND A.ProcTypeSeq = PT.ProcTypeSeq
    JOIN EVDM_TPDPOPBaseProcess AS PP
      ON A.CompanySeq = PP.CompanySeq
     AND A.ProcSeq    = PP.ProcSeq
    JOIN EVDM_TPDPOPDailyProdPlan AS POP
      ON A.CompanySeq  = POP.CompanySeq
     AND A.ProcTypeSeq = POP.ProcTypeSeq
     AND A.ProcSeq     = POP.ProcSeq
     AND A.ProdPlanSeq = POP.ProdPlanSeq
    WHERE A.FactUnit = @FactUnit
),
Base2 AS
(
    -- ✅ 각 WorkSerl 행의 실제 작업시간(초) 계산
    SELECT
        B.*,
        CASE
            WHEN B.InDt IS NULL OR B.OutDt IS NULL THEN 0
            WHEN B.OutDt >= B.InDt THEN DATEDIFF(SECOND, B.InDt, B.OutDt)
            ELSE DATEDIFF(SECOND, B.InDt, DATEADD(DAY, 1, B.OutDt))  -- 자정 넘김 보정
        END AS RowWorkSeconds
    FROM Base AS B
),
ProcAgg AS
(
    SELECT
        CompanySeq, ProdPlanSeq, ItemSName, SerialNo,
        ProcTypeSeq, ProcTypeName, ProcSeq, ProcName,
        COUNT(WorkSerl) AS WorkSerlCnt,
        MIN(InDt)       AS ProcInDt,
        MAX(OutDt)      AS ProcOutDt,
        SUM(RowWorkSeconds) AS ProcInputSeconds   -- ✅ ProcSeq(=WorkSeq) 투입공수(초)
    FROM Base2
    GROUP BY
        CompanySeq, ProdPlanSeq, ItemSName, SerialNo,
        ProcTypeSeq, ProcTypeName, ProcSeq, ProcName
),
Final AS
(
    SELECT
        *,
        MIN(ProcInDt)  OVER (PARTITION BY CompanySeq, ProdPlanSeq, SerialNo, ProcTypeSeq) AS ProcTypeInDt,
        MAX(ProcOutDt) OVER (PARTITION BY CompanySeq, ProdPlanSeq, SerialNo, ProcTypeSeq) AS ProcTypeOutDt,
        SUM(ProcInputSeconds) OVER (PARTITION BY CompanySeq, ProdPlanSeq, SerialNo, ProcTypeSeq) AS ProcTypeInputSeconds
        -- ✅ ProcTypeSeq 투입공수(초) (ProcSeq 합산)
    FROM ProcAgg
),
N AS
(
    -- 날짜 확장용 숫자(0..9999)
    SELECT TOP (10000)
           ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) - 1 AS n
    FROM sys.all_objects a
    CROSS JOIN sys.all_objects b
)
SELECT
    F.ProdPlanSeq,
    F.ItemSName,
    F.SerialNo,
    F.ProcTypeSeq,
    F.ProcTypeName,
    F.ProcSeq,
    F.ProcName,
    F.WorkSerlCnt,
    F.ProcInDt,
    F.ProcOutDt,
    F.ProcTypeInDt,
    F.ProcTypeOutDt,

    -- ✅ 투입공수(시간/일) : ProcSeq 단위
    ROUND(ISNULL(F.ProcInputSeconds, 0) / 3600.0, 2) AS ProcInputHours,
    ROUND(ISNULL(F.ProcInputSeconds, 0) / 28800.0, 2) AS ProcInputDays_8h,  -- 1일=8시간

    -- ✅ 투입공수(시간/일) : ProcTypeSeq 단위
    ROUND(ISNULL(F.ProcTypeInputSeconds, 0) / 3600.0, 2) AS ProcTypeInputHours,
    ROUND(ISNULL(F.ProcTypeInputSeconds, 0) / 28800.0, 2) AS ProcTypeInputDays_8h,

    -- ✅ 워킹데이(일) : 주말 제외, 시간까지 반영, 반올림(2자리)
    ROUND(ISNULL(P.ProcBizSeconds, 0) / 86400.0, 2) AS ProcDays_WD,
    ROUND(ISNULL(T.ProcTypeBizSeconds, 0) / 86400.0, 2) AS ProcTypeDays_WD
FROM Final AS F

-- ProcSeq(=WorkSeq) 기준 워킹초 합산
CROSS APPLY
(
    SELECT
        SUM(DATEDIFF(SECOND, X.OverlapStart, X.OverlapEnd)) AS ProcBizSeconds
    FROM
    (
        SELECT
            DayDate = DATEADD(DAY, N.n, CAST(F.ProcInDt AS date)),
            OverlapStart =
                CASE
                    WHEN F.ProcInDt > CAST(DATEADD(DAY, N.n, CAST(F.ProcInDt AS date)) AS datetime)
                    THEN F.ProcInDt
                    ELSE CAST(DATEADD(DAY, N.n, CAST(F.ProcInDt AS date)) AS datetime)
                END,
            OverlapEnd =
                CASE
                    WHEN F.ProcOutDt < DATEADD(DAY, 1, CAST(DATEADD(DAY, N.n, CAST(F.ProcInDt AS date)) AS datetime))
                    THEN F.ProcOutDt
                    ELSE DATEADD(DAY, 1, CAST(DATEADD(DAY, N.n, CAST(F.ProcInDt AS date)) AS datetime))
                END
        FROM N
        WHERE F.ProcInDt  IS NOT NULL
          AND F.ProcOutDt IS NOT NULL
          AND F.ProcOutDt > F.ProcInDt
          AND DATEADD(DAY, N.n, CAST(F.ProcInDt AS date)) <= CAST(F.ProcOutDt AS date)
    ) AS X
    WHERE DATEPART(WEEKDAY, X.DayDate) <= 5
      AND X.OverlapEnd > X.OverlapStart
) AS P

-- ProcTypeSeq 기준 워킹초 합산
CROSS APPLY
(
    SELECT
        SUM(DATEDIFF(SECOND, X.OverlapStart, X.OverlapEnd)) AS ProcTypeBizSeconds
    FROM
    (
        SELECT
            DayDate = DATEADD(DAY, N.n, CAST(F.ProcTypeInDt AS date)),
            OverlapStart =
                CASE
                    WHEN F.ProcTypeInDt > CAST(DATEADD(DAY, N.n, CAST(F.ProcTypeInDt AS date)) AS datetime)
                    THEN F.ProcTypeInDt
                    ELSE CAST(DATEADD(DAY, N.n, CAST(F.ProcTypeInDt AS date)) AS datetime)
                END,
            OverlapEnd =
                CASE
                    WHEN F.ProcTypeOutDt < DATEADD(DAY, 1, CAST(DATEADD(DAY, N.n, CAST(F.ProcTypeInDt AS date)) AS datetime))
                    THEN F.ProcTypeOutDt
                    ELSE DATEADD(DAY, 1, CAST(DATEADD(DAY, N.n, CAST(F.ProcTypeInDt AS date)) AS datetime))
                END
        FROM N
        WHERE F.ProcTypeInDt  IS NOT NULL
          AND F.ProcTypeOutDt IS NOT NULL
          AND F.ProcTypeOutDt > F.ProcTypeInDt
          AND DATEADD(DAY, N.n, CAST(F.ProcTypeInDt AS date)) <= CAST(F.ProcTypeOutDt AS date)
    ) AS X
    WHERE DATEPART(WEEKDAY, X.DayDate) <= 5
      AND X.OverlapEnd > X.OverlapStart
) AS T
ORDER BY F.ProdPlanSeq, F.ProcTypeSeq, F.ProcSeq;
`;

/** ── API ─────────────────────────────────────────────────────── */
export default async function handler(req, res) {
    if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // FactUnit 파라미터 검증
    const factUnitParam = req.query.factUnit;
    const factUnit = factUnitParam ? Number(factUnitParam) : 2;

    if (!Number.isInteger(factUnit) || factUnit < 0) {
        return res.status(400).json({
            error: 'Invalid factUnit parameter. Must be a positive integer.'
        });
    }

    try {
        const pool = await getPool();

        // 파라미터화된 쿼리 실행 (SQL Injection 방지)
        const result = await pool
            .request()
            .input('FactUnit', sql.Int, factUnit)
            .query(PRODUCTION_QUERY);

        const rows = result?.recordset ?? [];

        console.log(`[live-grid] Query executed successfully. Rows: ${rows.length}, FactUnit: ${factUnit}`);

        return res.status(200).json({
            success: true,
            data: rows,
            rowCount: rows.length,
            factUnit: factUnit,
            timestamp: new Date().toISOString()
        });
    } catch (err) {
        console.error('[live-grid] error:', err);

        // 더 구체적인 에러 응답
        const statusCode = err.code === 'ECONNREFUSED' ? 503 : 500;
        return res.status(statusCode).json({
            error: 'Database query failed',
            message: process.env.NODE_ENV === 'development' ? err.message : undefined,
            code: err.code
        });
    }
}
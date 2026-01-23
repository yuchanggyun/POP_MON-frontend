// pages/api/process-completion/index.ts
import type { NextApiRequest, NextApiResponse } from "next";
import sql from "mssql";

/** ── DB 연결 풀 캐시 (핫리로드 대응) ───────────────────────────── */
let cachedPool: sql.ConnectionPool | null = null;

async function getPool() {
    if (cachedPool && cachedPool.connected) return cachedPool;

    // 끊긴 풀 정리
    if (cachedPool && !cachedPool.connected) {
        try {
            await cachedPool.close();
        } catch {}
        cachedPool = null;
    }

    const rawHost = process.env.DB_HOST || process.env.DB_SERVER || "127.0.0.1";
    let server = rawHost;
    let port: number | undefined;
    let instanceName: string | undefined;

    // host\instance 형식 파싱
    if (rawHost.includes("\\")) {
        const [h, inst] = rawHost.split("\\");
        server = h;
        instanceName = inst;
    }
    // host:port 형식 파싱
    else if (rawHost.includes(":")) {
        const [h, p] = rawHost.split(":");
        server = h;
        port = Number(p) || undefined;
    }

    // 환경변수에서 포트 우선 적용
    const envPort = process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined;
    port = envPort || port;

    // instanceName이면 port 동시 지정은 충돌 가능 → 제거
    if (instanceName) port = undefined;

    const config: sql.config = {
        user: process.env.DB_USER || "sa",
        password: process.env.DB_PW || process.env.DB_PASSWORD || "",
        server,
        database: process.env.DB_NAME || "KSYSTEM",
        ...(port ? { port } : {}),
        options: {
            encrypt: false,
            trustServerCertificate: true,
            ...(instanceName ? { instanceName } : {}),
        },
        pool: {
            max: 10,
            min: 0,
            idleTimeoutMillis: 30000,
        },
    };

    try {
        cachedPool = await new sql.ConnectionPool(config).connect();
        console.log("[DB] Connection pool created successfully");
        return cachedPool;
    } catch (error) {
        console.error("[DB Connection Error]", error);
        cachedPool = null;
        throw error;
    }
}

/** XML 깨짐 방지 */
function safeXml(value: unknown) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

interface ProcessCompletionRequest {
    factUnit?: number;
    modelSeq?: number;
    serialNo?: string;
    specSeq?: number;
    workingEndDate?: string;
}

type ProcessCompletionResponse =
    | {
    success: true;
    columns: { id: number; name: string }[];
    data: any[];
}
    | {
    success: false;
    error: string;
}
    | {
    message: string;
    requiredParams: Record<string, string>;
};

export default async function handler(
    req: NextApiRequest,
    res: NextApiResponse<ProcessCompletionResponse>
) {
    // GET: 사용 가이드
    if (req.method === "GET") {
        return res.status(200).json({
            message: "Use POST method to query process completion data",
            requiredParams: {
                factUnit: "number (optional)",
                modelSeq: "number (optional)",
                serialNo: "string (optional)",
                specSeq: "number (optional)",
                workingEndDate: "string (optional, format: YYYYMM)",
            },
        });
    }

    // POST만 허용
    if (req.method !== "POST") {
        res.setHeader("Allow", ["GET", "POST"]);
        return res.status(405).json({ success: false, error: "Method Not Allowed" });
    }

    try {
        const body = (req.body || {}) as ProcessCompletionRequest;

        const factUnit = body.factUnit ?? 0;
        const modelSeq = body.modelSeq ?? 0;
        const serialNo = body.serialNo ?? "";
        const specSeq = body.specSeq ?? 0;
        const workingEndDate = body.workingEndDate ?? "";

        // XML 파라미터 생성
        const xmlDocument = `<ROOT>
  <DataBlock1>
    <WorkingTag>A</WorkingTag>
    <IDX_NO>1</IDX_NO>
    <Status>0</Status>
    <DataSeq>1</DataSeq>
    <Selected>1</Selected>
    <TABLE_NAME>DataBlock1</TABLE_NAME>
    <IsChangedMst>0</IsChangedMst>
    <FactUnit>${safeXml(factUnit)}</FactUnit>
    <SerialNo>${safeXml(serialNo)}</SerialNo>
    <SpecSeq>${safeXml(specSeq)}</SpecSeq>
    <WorkingENDDate>${safeXml(workingEndDate)}</WorkingENDDate>
    <ModelSeq>${safeXml(modelSeq)}</ModelSeq>
  </DataBlock1>
</ROOT>`;

        const pool = await getPool();

        const spResult = await pool
            .request()
            .input("xmlDocument", sql.NVarChar(sql.MAX), xmlDocument)
            .input("xmlFlags", sql.Int, 2)
            .input("ServiceSeq", sql.Int, 2003127)
            .input("WorkingTag", sql.NVarChar(10), "")
            .input("CompanySeq", sql.Int, 1)
            .input("LanguageSeq", sql.Int, 1)
            .input("UserSeq", sql.Int, 603)
            .input("PgmSeq", sql.Int, 2003810)
            .execute("evdm_TPDPOPDailyWorkProcTypeWorkEndQuery");

        const columns = spResult.recordsets?.[0] ?? [];
        const fixedData = spResult.recordsets?.[1] ?? [];
        const dynamicData = spResult.recordsets?.[2] ?? [];

        // 성능 개선: Map 사용
        const dynMap = new Map<string, any>();
        for (const d of dynamicData) {
            dynMap.set(`${d.RowIDX}:${d.ColIDX}`, d);
        }

        const processedData = fixedData.map((plan: any) => {
            const processes = columns.map((col: any) => {
                const processData = dynMap.get(`${plan.RowIDX}:${col.ColIDX}`);

                if (processData?.StatusValue) {
                    const lines = String(processData.StatusValue)
                        .split("\n")
                        .map((l: string) => l.trim())
                        .filter(Boolean);

                    const statusLine = lines[0] || "";
                    const processName = lines[lines.length - 1] || "";

                    const [statusRaw, dateRaw] = statusLine.split("/").map((s: string) => s.trim());

                    return {
                        colId: col.ColIDX,
                        columnName: col.Title,
                        status: statusRaw || "미완",
                        date: dateRaw || "",
                        process: processName.replace(/^BP_/, ""),
                    };
                }

                return {
                    colId: col.ColIDX,
                    columnName: col.Title,
                    status: "미완",
                    date: "",
                    process: "",
                };
            });

            return {
                rowIdx: plan.RowIDX,
                prodPlanSeq: plan.ProdPlanSeq,
                modelSeq: plan.ModelSeq,
                modelName: plan.ModelName,
                serialNo: plan.SerialNo,
                prodPlanNo: plan.ProdPlanNo,
                totalWorkTime: plan.TotWorkTime,
                processes,
            };
        });

        return res.status(200).json({
            success: true,
            columns: columns.map((col: any) => ({
                id: col.ColIDX,
                name: col.Title,
            })),
            data: processedData,
        });
    } catch (error: any) {
        console.error("API Error:", error);
        return res.status(500).json({
            success: false,
            error: error?.message || "Unknown error",
        });
    }
}
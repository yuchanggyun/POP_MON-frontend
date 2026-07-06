// GET /api/today-jegwan?date=YYYY-MM-DD
// FE사업부 제관 부문 금일 작업 실적. READ-ONLY (.206 EVDM).
//
// 데이터 원천 (2026-07-06 실DB 검증):
//   EVDM_TPDPOPDailyWork(작업)  × EVDM_TPDPOPDailyWorker(작업자·일자별 시간)
//   × EVDM_TPDPOPBaseProcess(세부공정명 'FE_제관_{N}단-{공정}')
//   × EVDM_TPDPOPDailyProdPlan(PoPProcSeq+ProcSeq → 모델/호기; 팬아웃 0 검증)
//   × _TDAUMinor(모델명) × _TDAEMP(작업자명)
// 표준 SP evdm_TPDPOPDailyWorkProcDailyWorkingQuery 는 제관을 명시 제외
// (NOT LIKE '%사다리제관%'/'%굴절붐%제관%')하므로 직접 조회한다.
//
// date 미지정 = 금일. 금일 실적 0건이면 가장 최근 실적일로 자동 폴백(autoFallback).
import type { NextApiRequest, NextApiResponse } from 'next';
import sql from 'mssql';
// @ts-ignore — ESM .mjs 공통 모듈(런타임 webpack이 해석)
import { getPool } from '../../lib/db.mjs';

type WorkerInfo = { empSeq: number; name: string; hours: number };

type JegwanCard = {
  workSeq: number;
  zone: string;
  dan: string; // '1단'~'6단' | '보조레일' | '전체' | ''
  procName: string;
  modelName: string;
  serialNo: string;
  workStatus: number;
  statusLabel: string;
  workerCount: number;
  totalHours: number;
  workers: WorkerInfo[];
};

type Ok = {
  ok: true;
  data: {
    date: string; // 실제 표시 일자 YYYYMMDD
    requestedDate: string;
    autoFallback: boolean;
    cards: JegwanCard[];
    summary: {
      activeZones: number;
      units: number;
      workers: number;
      totalHours: number;
    };
  };
};
type Err = { ok: false; error: string; code: string };

const STATUS_LABELS: Record<number, string> = {
  2000278001: '작업중',
  2000278002: '작업중단',
  2000278003: '퇴근',
  2000278004: '작업완료',
  2000278005: '작업대기',
};

// BaseProcess.ProcName 접미 → 화면 공정존 (스크린샷 보드 기준)
const ZONE_RULES: Array<[RegExp, string]> = [
  [/\[준비\]\s*서브작업/, '서브작업'],
  [/\[준비\]\s*파이프 절단작업/, '파이프 절단'],
  [/단품취부/, '단품취부'],
  [/단품 용접작업/, '단품용접'],
  [/본용접/, '본용접'],
  [/사상 및 수정작업/, '사상 및 수정작업'],
  [/화염교정작업/, '화염교정'],
  [/가조립 및 승강기레일 용접/, '가조립 레일용접'],
  [/자주검사/, '자주검사'],
];

function resolveZone(procName: string): string {
  for (const [re, zone] of ZONE_RULES) {
    if (re.test(procName)) return zone;
  }
  return '기타 제관'; // 사다리제관/굴절붐 제관 등 통합공정 (데이터 유실 방지)
}

function resolveDan(procName: string): string {
  const m = procName.match(/FE_제관_(\d)단/);
  if (m) return `${m[1]}단`;
  if (/보조레일/.test(procName)) return '보조레일';
  if (/FE_제관_전체/.test(procName)) return '전체';
  return '';
}

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function normalizeDateParam(v: unknown): string | null {
  if (v == null || v === '') return null;
  const s = String(Array.isArray(v) ? v[0] : v).replace(/-/g, '').trim();
  return /^\d{8}$/.test(s) ? s : null;
}

const ROWS_SQL = `
SELECT
  BP.ProcName,
  ISNULL(MD.MinorName, '') AS ModelName,
  ISNULL(POP.SerialNo, '') AS SerialNo,
  WK.WorkSeq, WK.WorkStatus,
  WKR.EmpSeq, ISNULL(E.EmpName, '') AS EmpName,
  CASE WHEN ISNULL(WKR.TotalWorkingHour, '') = '' THEN 0
       ELSE CAST(LEFT(WKR.TotalWorkingHour, 2) AS INT) * 60
          + CAST(SUBSTRING(WKR.TotalWorkingHour, 4, 2) AS INT) END AS TotalMinutes
FROM EVDM_TPDPOPDailyWork WK
JOIN EVDM_TPDPOPDailyWorker WKR
  ON WK.CompanySeq = WKR.CompanySeq AND WK.WorkSeq = WKR.WorkSeq
JOIN EVDM_TPDPOPBaseProcess BP
  ON BP.CompanySeq = WK.CompanySeq AND BP.ProcSeq = WK.ProcSeq
OUTER APPLY (
  SELECT TOP 1 PP.ModelSeq, PP.SerialNo
  FROM EVDM_TPDPOPDailyProdPlan PP
  WHERE PP.CompanySeq = WK.CompanySeq
    AND PP.PoPProcSeq = WK.PoPProcSeq
    AND PP.ProcSeq = WK.ProcSeq
) POP
LEFT JOIN _TDAUMinor MD ON MD.CompanySeq = WK.CompanySeq AND MD.MinorSeq = POP.ModelSeq
LEFT JOIN _TDAEMP E ON E.CompanySeq = WKR.CompanySeq AND E.EmpSeq = WKR.EmpSeq
WHERE WK.CompanySeq = 1
  AND WK.FactUnit = 3
  AND WKR.WorkingDate = @workingDate
  AND BP.ProcName LIKE N'%제관%'
ORDER BY BP.ProcName, WK.WorkSeq, WKR.EmpSeq
`;

const LATEST_DATE_SQL = `
SELECT MAX(WKR.WorkingDate) AS LatestDate
FROM EVDM_TPDPOPDailyWork WK
JOIN EVDM_TPDPOPDailyWorker WKR
  ON WK.CompanySeq = WKR.CompanySeq AND WK.WorkSeq = WKR.WorkSeq
JOIN EVDM_TPDPOPBaseProcess BP
  ON BP.CompanySeq = WK.CompanySeq AND BP.ProcSeq = WK.ProcSeq
WHERE WK.CompanySeq = 1
  AND WK.FactUnit = 3
  AND WKR.WorkingDate <= @workingDate
  AND BP.ProcName LIKE N'%제관%'
`;

async function fetchRows(pool: sql.ConnectionPool, workingDate: string) {
  const r = await pool
    .request()
    .input('workingDate', sql.NVarChar(10), workingDate)
    .query(ROWS_SQL);
  return r.recordset ?? [];
}

function buildCards(rows: any[]): JegwanCard[] {
  const byWork = new Map<number, JegwanCard>();
  for (const row of rows) {
    const workSeq = Number(row.WorkSeq);
    let card = byWork.get(workSeq);
    if (!card) {
      const procName = String(row.ProcName ?? '');
      const workStatus = Number(row.WorkStatus ?? 0);
      card = {
        workSeq,
        zone: resolveZone(procName),
        dan: resolveDan(procName),
        procName,
        modelName: String(row.ModelName ?? ''),
        serialNo: String(row.SerialNo ?? ''),
        workStatus,
        statusLabel: STATUS_LABELS[workStatus] ?? '-',
        workerCount: 0,
        totalHours: 0,
        workers: [],
      };
      byWork.set(workSeq, card);
    }
    const hours = Number(row.TotalMinutes ?? 0) / 60;
    const name = String(row.EmpName ?? '').trim();
    card = {
      ...card,
      workerCount: card.workerCount + 1,
      totalHours: card.totalHours + hours,
      workers: [
        ...card.workers,
        { empSeq: Number(row.EmpSeq ?? 0), name, hours: Math.round(hours * 10) / 10 },
      ],
    };
    byWork.set(workSeq, card);
  }
  return Array.from(byWork.values()).map((c) => ({
    ...c,
    totalHours: Math.round(c.totalHours * 10) / 10,
  }));
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Ok | Err>
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res
      .status(405)
      .json({ ok: false, error: 'Method Not Allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  const explicit = normalizeDateParam(req.query.date);
  if (req.query.date && !explicit) {
    return res
      .status(400)
      .json({ ok: false, error: 'date는 YYYY-MM-DD 형식이어야 합니다.', code: 'BAD_DATE' });
  }
  const requestedDate = explicit ?? ymd(new Date());

  try {
    const pool = await getPool();
    let date = requestedDate;
    let rows = await fetchRows(pool, date);
    let autoFallback = false;

    // 명시 date 없이(금일 조회) 실적 0건이면 가장 최근 실적일로 폴백 (월요일 → 지난 금요일 등)
    if (rows.length === 0 && !explicit) {
      const lr = await pool
        .request()
        .input('workingDate', sql.NVarChar(10), date)
        .query(LATEST_DATE_SQL);
      const latest = lr.recordset?.[0]?.LatestDate;
      if (latest && latest !== date) {
        date = String(latest);
        rows = await fetchRows(pool, date);
        autoFallback = rows.length > 0;
      }
    }

    const cards = buildCards(rows);
    const empSet = new Set<number>();
    const unitSet = new Set<string>();
    const zoneSet = new Set<string>();
    let totalHours = 0;
    for (const c of cards) {
      zoneSet.add(c.zone);
      unitSet.add(`${c.modelName}/${c.serialNo}`);
      totalHours += c.totalHours;
      for (const w of c.workers) empSet.add(w.empSeq);
    }

    return res.status(200).json({
      ok: true,
      data: {
        date,
        requestedDate,
        autoFallback,
        cards,
        summary: {
          activeZones: zoneSet.size,
          units: unitSet.size,
          workers: empSet.size,
          totalHours: Math.round(totalHours * 10) / 10,
        },
      },
    });
  } catch (e: any) {
    console.error('[today-jegwan API error]', e);
    return res.status(500).json({
      ok: false,
      error: e?.message || String(e),
      code: 'DB_ERROR',
    });
  }
}

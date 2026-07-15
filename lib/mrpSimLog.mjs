// BOMHub MRP 시뮬 이력 (EVDM_TPDBomHubMRPSimLog — 웹 전용 스냅샷 테이블).
// 쓰기 게이트 MRP_SIMLOG_WRITE_ENABLED. ERP 원본 테이블 불변. ospWorkLog.mjs 패턴 미러.
// 스펙: docs/superpowers/specs/2026-07-14-bomhub-mrp-simlog-design.md
import sql from 'mssql';

const TABLE = 'EVDM_TPDBomHubMRPSimLog';

export function isSimLogWriteEnabled() {
  const v = String(process.env.MRP_SIMLOG_WRITE_ENABLED || '').trim().toLowerCase();
  return v === 'true' || v === '1';
}
const GATED = { ok: false, gated: true, message: '쓰기 비활성(MRP_SIMLOG_WRITE_ENABLED=off)' };

function intId(id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new Error('id는 양의 정수여야 합니다');
  return n;
}
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : null);

/** 시뮬 입력/결과 → INSERT 행 (요약 계산). 입력 불변. */
export function toSnapshotRow({ bizUnit, specSeq, specName, orders, rows, calcMode }) {
  const list = Array.isArray(rows) ? rows : [];
  const ords = Array.isArray(orders) ? orders : [];
  const poRows = list.filter((r) => Number(r.PoQty) > 0);
  return {
    BizUnit: Number(bizUnit), SpecSeq: Number(specSeq),
    SpecName: str(specName, 100),
    OrderCount: ords.length,
    OrdersJson: JSON.stringify(ords),
    MaterialCount: list.length,
    PoNeedCount: poRows.length,
    PoQtySum: poRows.reduce((s, r) => s + Number(r.PoQty), 0),
    ResultJson: JSON.stringify(list),
    CalcMode: calcMode === 2 ? '2' : '1',
  };
}

export function buildInsertSimLog(row) {
  return {
    text: `INSERT INTO ${TABLE}
      (CompanySeq, RunDate, BizUnit, SpecSeq, SpecName, OrderCount, OrdersJson,
       MaterialCount, PoNeedCount, PoQtySum, ResultJson, Memo, Archived, CalcMode)
      VALUES (1, GETDATE(), @BizUnit, @SpecSeq, @SpecName, @OrderCount, @OrdersJson,
       @MaterialCount, @PoNeedCount, @PoQtySum, @ResultJson, NULL, '0', @CalcMode);
      SELECT SCOPE_IDENTITY() AS SimLogSeq;`,
    inputs: [
      { name: 'BizUnit', type: 'Int', value: row.BizUnit },
      { name: 'SpecSeq', type: 'Int', value: row.SpecSeq },
      { name: 'SpecName', type: 'NVarChar', value: row.SpecName },
      { name: 'OrderCount', type: 'Int', value: row.OrderCount },
      { name: 'OrdersJson', type: 'NVarCharMax', value: row.OrdersJson },
      { name: 'MaterialCount', type: 'Int', value: row.MaterialCount },
      { name: 'PoNeedCount', type: 'Int', value: row.PoNeedCount },
      { name: 'PoQtySum', type: 'Decimal', value: row.PoQtySum },
      { name: 'ResultJson', type: 'NVarCharMax', value: row.ResultJson },
      { name: 'CalcMode', type: 'Char', value: row.CalcMode },
    ],
  };
}

/** 임시분 정리: 7일 초과 또는 최근 30건 밖 (보관분 제외) */
export function buildCleanupTemp() {
  return {
    text: `DELETE FROM ${TABLE}
      WHERE Archived='0' AND (
        RunDate < DATEADD(DAY, -7, GETDATE())
        OR SimLogSeq NOT IN (
          SELECT TOP 30 SimLogSeq FROM ${TABLE} WHERE Archived='0'
          ORDER BY RunDate DESC, SimLogSeq DESC))`,
    inputs: [],
  };
}

export function buildListSimLogs({ bizUnit = 0, specSeq = 0, limit = 50 } = {}) {
  return {
    text: `SELECT TOP (@Limit) SimLogSeq, RunDate, BizUnit, SpecSeq, SpecName,
        OrderCount, MaterialCount, PoNeedCount, PoQtySum, Memo, Archived, CalcMode
      FROM ${TABLE}
      WHERE (@BizUnit=0 OR BizUnit=@BizUnit) AND (@SpecSeq=0 OR SpecSeq=@SpecSeq)
      ORDER BY RunDate DESC, SimLogSeq DESC`,
    inputs: [
      { name: 'Limit', type: 'Int', value: Math.min(Math.max(Number(limit) || 50, 1), 200) },
      { name: 'BizUnit', type: 'Int', value: Number(bizUnit) || 0 },
      { name: 'SpecSeq', type: 'Int', value: Number(specSeq) || 0 },
    ],
  };
}

export function buildGetSimLog(id) {
  return {
    text: `SELECT SimLogSeq, RunDate, BizUnit, SpecSeq, SpecName, OrderCount, OrdersJson,
        MaterialCount, PoNeedCount, PoQtySum, ResultJson, Memo, Archived, CalcMode
      FROM ${TABLE} WHERE SimLogSeq=@Id`,
    inputs: [{ name: 'Id', type: 'Int', value: intId(id) }],
  };
}

export function buildPatchSimLog(id, { archived, memo } = {}) {
  const sets = []; const inputs = [{ name: 'Id', type: 'Int', value: intId(id) }];
  if (archived !== undefined) {
    if (archived !== '0' && archived !== '1') throw new Error("archived는 '0'|'1'");
    sets.push('Archived=@Archived');
    inputs.push({ name: 'Archived', type: 'Char', value: archived });
  }
  if (memo !== undefined) {
    sets.push('Memo=@Memo');
    inputs.push({ name: 'Memo', type: 'NVarChar', value: memo === null ? null : str(String(memo), 200) });
  }
  if (sets.length === 0) throw new Error('갱신할 필드가 없습니다');
  return { text: `UPDATE ${TABLE} SET ${sets.join(', ')} WHERE SimLogSeq=@Id`, inputs };
}

export function buildDeleteSimLog(id) {
  return {
    text: `DELETE FROM ${TABLE} WHERE SimLogSeq=@Id`,
    inputs: [{ name: 'Id', type: 'Int', value: intId(id) }],
  };
}

const TYPES = {
  Int: () => sql.Int, Char: () => sql.Char(1), Decimal: () => sql.Decimal(19, 5),
  NVarChar: () => sql.NVarChar(200), NVarCharMax: () => sql.NVarChar(sql.MAX),
};
async function run(pool, { text, inputs }) {
  const req = pool.request();
  for (const i of inputs) req.input(i.name, TYPES[i.type](), i.value);
  return req.query(text);
}

export async function insertSimLog(pool, input) {
  if (!isSimLogWriteEnabled()) return GATED;
  const r = await run(pool, buildInsertSimLog(toSnapshotRow(input)));
  return { ok: true, simLogSeq: Number(r.recordset?.[0]?.SimLogSeq) || null };
}
export async function cleanupTempLogs(pool) {
  if (!isSimLogWriteEnabled()) return GATED;
  const r = await run(pool, buildCleanupTemp());
  return { ok: true, deleted: r.rowsAffected?.[0] ?? 0 };
}
export async function listSimLogs(pool, filter) {
  const r = await run(pool, buildListSimLogs(filter));
  return r.recordset ?? [];
}
export async function getSimLog(pool, id) {
  const r = await run(pool, buildGetSimLog(id));
  const row = r.recordset?.[0];
  if (!row) return null;
  const { ResultJson, OrdersJson, ...header } = row;
  return { header: { ...header, orders: JSON.parse(OrdersJson || '[]') }, rows: JSON.parse(ResultJson || '[]') };
}
export async function patchSimLog(pool, id, patch) {
  if (!isSimLogWriteEnabled()) return GATED;
  const r = await run(pool, buildPatchSimLog(id, patch));
  return { ok: true, updated: r.rowsAffected?.[0] ?? 0 };
}
export async function deleteSimLog(pool, id) {
  if (!isSimLogWriteEnabled()) return GATED;
  const r = await run(pool, buildDeleteSimLog(id));
  return { ok: true, deleted: r.rowsAffected?.[0] ?? 0 };
}

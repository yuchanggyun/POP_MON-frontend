const XML_ESC: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
};

function escapeXml(v: unknown): string {
  return String(v).replace(/[&<>"']/g, (c) => XML_ESC[c]);
}

function rowXml(fields: Record<string, unknown>): string {
  return Object.entries(fields)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
}

export function buildQueryEnvelope(
  fields: Record<string, unknown>,
  dataBlock = 'DataBlock1',
): string {
  return `<ROOT><${dataBlock}>${rowXml(fields)}</${dataBlock}></ROOT>`;
}

/**
 * 행별 CommonHeader(WorkingTag/IDX_NO/DataSeq/Selected/Status/Result/ROW_IDX) 기본값 병합, 행 값 우선.
 * IDX_NO/DataSeq=i+1(1-based), ROW_IDX=i(0-based) — work-entry 검증 규약
 * (pop-work-entry.write.util.ts, NET-ZERO ×4 실검증 통과) 준거.
 */
export function buildWriteEnvelope(
  rows: readonly Record<string, unknown>[],
  dataBlock = 'DataBlock1',
): string {
  const blocks = rows
    .map((row, i) => {
      const header = {
        WorkingTag: row.WorkingTag ?? 'A',
        IDX_NO: i + 1, DataSeq: i + 1, Selected: 1, Status: 0, Result: '', ROW_IDX: i,
      };
      return `<${dataBlock}>${rowXml({ ...header, ...row })}</${dataBlock}>`;
    })
    .join('');
  return `<ROOT>${blocks}</ROOT>`;
}

function formatYmd(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}

/** 체인 단계 간 전달용: Date→YYYYMMDD 문자열, null/undefined 필드 제거 */
export function recordsToRows(
  records: readonly Record<string, unknown>[],
): Record<string, unknown>[] {
  return records.map((rec) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      if (v === null || v === undefined) continue;
      out[k] = v instanceof Date ? formatYmd(v) : v;
    }
    return out;
  });
}

export function hasErrorRows(rows: readonly Record<string, unknown>[]): boolean {
  return rows.some((r) => Number(r.Status ?? 0) !== 0);
}

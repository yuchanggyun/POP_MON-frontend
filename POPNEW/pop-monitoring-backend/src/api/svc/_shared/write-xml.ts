import { escapeXml } from '../../../common/utils/xml.util';

/**
 * DataBlock 단위 쓰기 XML 조립. SP EXEC용 ROOT XML.
 * blocks: { DataBlockName: [ { 컬럼명: 값 }, ... ] }
 */
export function buildRootXml(blocks: Record<string, Record<string, unknown>[]>): string {
  let out = '<ROOT>';
  for (const [block, rows] of Object.entries(blocks)) {
    for (const row of rows) {
      out += `<${block}>`;
      for (const [k, v] of Object.entries(row)) {
        out += `<${k}>${escapeXml(String(v ?? ''))}</${k}>`;
      }
      out += `</${block}>`;
    }
  }
  return out + '</ROOT>';
}

/** SP Check 출력(recordsets[0][0])에서 지정 키만 추출. */
export function parseCheckOut(
  result: { recordsets: unknown[][] },
  keys: string[],
): Record<string, unknown> {
  const first = (result.recordsets?.[0]?.[0] ?? {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = first[k];
  return out;
}

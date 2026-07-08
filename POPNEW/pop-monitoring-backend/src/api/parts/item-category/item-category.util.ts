// 엑셀 벌크 행 검증 — DB 접근 없는 순수 함수 (line은 엑셀 기준: 헤더=1행, 데이터 2행부터)
export interface BulkInputRow { itemNo: string; categoryCode: string; }
export interface BulkValidRow { line: number; itemNo: string; itemSeq: number; categoryCode: string; categorySeq: number; }
export type BulkErrorReason = '빈값' | '품번없음' | '품번중복매칭' | '코드없음' | '파일내중복';
export interface BulkErrorRow { line: number; itemNo: string; categoryCode: string; reason: BulkErrorReason; }

export function validateBulkRows(
  rows: BulkInputRow[],
  itemsByNo: Map<string, number[]>,      // ItemNo(원문) → ItemSeq[]
  categoriesByCode: Map<string, number>, // CategoryCode(대문자) → CategorySeq
): { valid: BulkValidRow[]; errors: BulkErrorRow[] } {
  const valid: BulkValidRow[] = [];
  const errors: BulkErrorRow[] = [];
  const seen = new Set<string>();

  rows.forEach((row, i) => {
    const line = i + 2;
    const itemNo = (row.itemNo ?? '').trim();
    const code = (row.categoryCode ?? '').trim().toUpperCase();
    const push = (reason: BulkErrorReason) => errors.push({ line, itemNo, categoryCode: code, reason });

    if (!itemNo || !code) return push('빈값');
    const upperNo = itemNo.toUpperCase();
    if (seen.has(upperNo)) return push('파일내중복');
    const seqs = itemsByNo.get(itemNo) ?? itemsByNo.get(upperNo);
    if (!seqs || seqs.length === 0) return push('품번없음');
    if (seqs.length > 1) return push('품번중복매칭');
    const categorySeq = categoriesByCode.get(code);
    if (categorySeq === undefined) return push('코드없음');
    seen.add(upperNo);
    valid.push({ line, itemNo, itemSeq: seqs[0], categoryCode: code, categorySeq });
  });
  return { valid, errors };
}

// app/(protected)/parts/item-category/_lib/excel.ts
// SheetJS(xlsx) 엑셀 일괄등록 파일 파싱 · 템플릿 다운로드

import * as XLSX from "xlsx";

export interface BulkFileRow { itemNo: string; categoryCode: string; }

/** 1행=헤더(품번, 카테고리코드), 2행부터 데이터 */
export async function parseBulkFile(file: File): Promise<BulkFileRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 }) as unknown[][];
  return rows.slice(1)
    .filter((r) => r && (r[0] != null || r[1] != null))
    .map((r) => ({ itemNo: String(r[0] ?? "").trim(), categoryCode: String(r[1] ?? "").trim() }));
}

export function downloadTemplate(): void {
  const ws = XLSX.utils.aoa_to_sheet([["품번", "카테고리코드"], ["AX000-2466A-1", "A"]]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "카테고리일괄");
  XLSX.writeFile(wb, "item-category-template.xlsx");
}

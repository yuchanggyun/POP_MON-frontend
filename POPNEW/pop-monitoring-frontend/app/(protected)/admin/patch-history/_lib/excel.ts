// xlsx@0.18.5. 참조: parts/item-category/_lib/excel.ts
import * as XLSX from "xlsx";
import type { WorkRow } from "./api";

export function exportWorksToXlsx(rows: WorkRow[]): void {
  const data = rows.map((w) => ({
    분류: w.module ?? "",
    작업번호: w.dbWorkSeq,
    작업명: w.workName ?? "",
    반영건수: w.applyCount,
    실패건수: w.failCount,
    시작시각: (w.startAt ?? "").replace("T", " ").slice(0, 19),
    종료시각: (w.endAt ?? "").replace("T", " ").slice(0, 19),
    작업자: w.userName ?? "",
    확정: w.isConfirm === "1" ? "확정" : "",
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "패치이력");
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `patch-history-${stamp}.xlsx`);
}

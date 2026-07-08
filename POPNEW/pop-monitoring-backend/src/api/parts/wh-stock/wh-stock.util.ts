// _WEB SP 4결과셋 → 렌더 구조 조립 (RS1의 colIdx는 배열 인덱스 = #Temp_InOutTitle IDENTITY(0,1) ORDER BY ColIDX)
export interface RawTitleRow { Title: string; TitleSeq: number; Title2: string; TitleSeq2: number; }
export interface RawFixedRow {
  RowIDX: number; WHKindName: string; WHName: string; FunctionWHName: string; ItemName: string;
  ItemNo: string; Spec: string; UnitName: string; AssetName: string; PrevQty: number; InQty: number;
  OutQty: number; StockQty: number; WHSeq: number; FunctionWHSeq: number; ItemSeq: number;
  UnitSeq: number; AssetSeq: number; IsUnitQry: string;
  ItemClassSSeq: number; ItemClassSName: string; ItemClassMSeq: number; ItemClassMName: string;
  ItemClassLSeq: number; ItemClassLName: string; SMPurKindName: string; CustSeq: number;
  CustName: string; DateFr: string; DateTo: string; CategorySeq: number; CategoryCode: string;
}
export interface RawCellRow { RowIDX: number | null; ColIDX: number | null; Qty: number | null; }
export interface RawSummaryRow { CategorySeq: number; CategoryCode: string; ItemCount: number; PrevQty: number; InQty: number; OutQty: number; StockQty: number; }

export interface StockColumn { colIdx: number; inOut: '입고' | '출고' | ''; kindName: string; }
export interface StockRow {
  rowIdx: number; whKindName: string; whName: string; functionWHName: string;
  itemName: string; itemNo: string; spec: string; unitName: string; assetName: string;
  prevQty: number; inQty: number; outQty: number; stockQty: number; itemSeq: number;
  itemClassLName: string; itemClassMName: string; itemClassSName: string;
  smPurKindName: string; custName: string; categorySeq: number; categoryCode: string;
  cells: Record<string, number>;
}
export interface StockSummaryRow { categorySeq: number; categoryCode: string; itemCount: number; prevQty: number; inQty: number; outQty: number; stockQty: number; }
export interface StockResult { columns: StockColumn[]; rows: StockRow[]; summary: StockSummaryRow[]; }

const t = (v: unknown) => String(v ?? '').trim();
const n = (v: unknown) => Number(v ?? 0);

export function assembleStock(
  titles: RawTitleRow[] | undefined,
  fixed: RawFixedRow[] | undefined,
  cells: RawCellRow[] | undefined,
  summary: RawSummaryRow[] | undefined,
): StockResult {
  const columns: StockColumn[] = (titles ?? []).map((row, i) => ({
    colIdx: i,
    inOut: (t(row.Title) === '입고' || t(row.Title) === '출고' ? t(row.Title) : '') as StockColumn['inOut'],
    kindName: t(row.Title2),
  }));

  const cellsByRow = new Map<number, Record<string, number>>();
  for (const c of cells ?? []) {
    if (c.RowIDX == null || c.ColIDX == null) continue;
    const bucket = cellsByRow.get(c.RowIDX) ?? {};
    bucket[String(c.ColIDX)] = n(c.Qty);
    cellsByRow.set(c.RowIDX, bucket);
  }

  const rows: StockRow[] = (fixed ?? []).map((r) => ({
    rowIdx: n(r.RowIDX), whKindName: t(r.WHKindName), whName: t(r.WHName),
    functionWHName: t(r.FunctionWHName), itemName: t(r.ItemName), itemNo: t(r.ItemNo),
    spec: t(r.Spec), unitName: t(r.UnitName), assetName: t(r.AssetName),
    prevQty: n(r.PrevQty), inQty: n(r.InQty), outQty: n(r.OutQty), stockQty: n(r.StockQty),
    itemSeq: n(r.ItemSeq), itemClassLName: t(r.ItemClassLName), itemClassMName: t(r.ItemClassMName),
    itemClassSName: t(r.ItemClassSName), smPurKindName: t(r.SMPurKindName), custName: t(r.CustName),
    categorySeq: n(r.CategorySeq), categoryCode: t(r.CategoryCode),
    cells: cellsByRow.get(n(r.RowIDX)) ?? {},
  }));

  const summaryRows: StockSummaryRow[] = (summary ?? []).map((s) => ({
    categorySeq: n(s.CategorySeq), categoryCode: t(s.CategoryCode), itemCount: n(s.ItemCount),
    prevQty: n(s.PrevQty), inQty: n(s.InQty), outQty: n(s.OutQty), stockQty: n(s.StockQty),
  }));

  return { columns, rows, summary: summaryRows };
}

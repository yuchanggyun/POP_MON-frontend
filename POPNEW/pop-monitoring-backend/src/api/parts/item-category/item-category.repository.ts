import { CategoryBodyDto } from './dto/request/category.dto';

export interface CategoryRow {
  categorySeq: number;
  categoryCode: string;
  stockPolicy: string;
  riskLevel: string;
  lifeCycle: string;
  exampleAT: string;
  exampleDR: string;
  exampleCP: string;
  remark: string;
  sortSeq: number;
  isUse: string;
  itemCount: number; // 매핑 품목수 (삭제 차단 판단·화면 표시)
}

export interface ItemSearchRow {
  itemSeq: number; itemNo: string; itemName: string; spec: string; assetName: string;
  categorySeq: number; categoryCode: string; total: number;
}
export interface ItemSearchResult { rows: ItemSearchRow[]; total: number; page: number; pageSize: number; }

export abstract class ItemCategoryRepository {
  abstract fetchCategories(): Promise<CategoryRow[]>;
  abstract createCategory(body: CategoryBodyDto, userSeq: number): Promise<number>; // 신규 CategorySeq
  abstract updateCategory(categorySeq: number, body: CategoryBodyDto, userSeq: number): Promise<void>;
  abstract deleteCategory(categorySeq: number, userSeq: number): Promise<void>; // 매핑 존재 시 ConflictException
  abstract searchItems(q: { query: string; categorySeq: number; unassigned: boolean; page: number; pageSize: number }): Promise<ItemSearchResult>;
  abstract assignItems(items: { itemSeq: number; categorySeq: number | null }[], userSeq: number): Promise<{ assigned: number; cleared: number }>;
  abstract fetchItemSeqsByNo(itemNos: string[]): Promise<Map<string, number[]>>;
  abstract bulkAssign(rows: { itemSeq: number; categorySeq: number }[], userSeq: number): Promise<number>;
}

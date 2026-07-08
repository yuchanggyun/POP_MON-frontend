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

export abstract class ItemCategoryRepository {
  abstract fetchCategories(): Promise<CategoryRow[]>;
  abstract createCategory(body: CategoryBodyDto, userSeq: number): Promise<number>; // 신규 CategorySeq
  abstract updateCategory(categorySeq: number, body: CategoryBodyDto, userSeq: number): Promise<void>;
  abstract deleteCategory(categorySeq: number, userSeq: number): Promise<void>; // 매핑 존재 시 ConflictException
}

import { BadRequestException, Injectable } from '@nestjs/common';
import { CategoryBodyDto } from './dto/request/category.dto';
import { BulkBodyDto, ItemSearchQueryDto, MappingBodyDto } from './dto/request/mapping.dto';
import { ItemCategoryRepository } from './item-category.repository';
import { validateBulkRows } from './item-category.util';

@Injectable()
export class ItemCategoryService {
  constructor(private readonly repo: ItemCategoryRepository) {}
  fetchCategories() { return this.repo.fetchCategories(); }
  async createCategory(body: CategoryBodyDto) {
    const categorySeq = await this.repo.createCategory(body, 0);
    return { categorySeq };
  }
  async updateCategory(categorySeq: number, body: CategoryBodyDto) {
    await this.repo.updateCategory(categorySeq, body, 0);
    return { categorySeq };
  }
  async deleteCategory(categorySeq: number) {
    await this.repo.deleteCategory(categorySeq, 0);
    return { categorySeq };
  }

  async searchItems(q: ItemSearchQueryDto) {
    return this.repo.searchItems({
      query: (q.query ?? '').trim(), categorySeq: q.categorySeq ?? 0,
      unassigned: q.unassigned === '1', page: q.page ?? 1, pageSize: Math.min(q.pageSize ?? 50, 200),
    });
  }
  async assignItems(body: MappingBodyDto) {
    if (body.items.length === 0 || body.items.length > 500)
      throw new BadRequestException('items는 1~500건이어야 합니다');
    return this.repo.assignItems(body.items.map((i) => ({ itemSeq: i.itemSeq, categorySeq: i.categorySeq ?? null })), 0);
  }
  async bulk(body: BulkBodyDto) {
    if (body.rows.length === 0 || body.rows.length > 5000)
      throw new BadRequestException('rows는 1~5000건이어야 합니다');
    const categories = await this.repo.fetchCategories();
    const categoriesByCode = new Map(categories.map((c) => [c.categoryCode.toUpperCase(), c.categorySeq]));
    const itemsByNo = await this.repo.fetchItemSeqsByNo([...new Set(body.rows.map((r) => r.itemNo.trim()))]);
    const { valid, errors } = validateBulkRows(body.rows, itemsByNo, categoriesByCode);
    if (body.dryRun) return { validCount: valid.length, errors, applied: 0 };
    const applied = await this.repo.bulkAssign(valid.map((v) => ({ itemSeq: v.itemSeq, categorySeq: v.categorySeq })), 0);
    return { validCount: valid.length, errors, applied };
  }
}

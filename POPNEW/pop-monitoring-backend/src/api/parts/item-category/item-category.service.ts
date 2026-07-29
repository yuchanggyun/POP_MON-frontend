import { BadRequestException, Injectable } from '@nestjs/common';
import { CategoryBodyDto } from './dto/request/category.dto';
import { BulkBodyDto, ItemSearchQueryDto, MappingBodyDto } from './dto/request/mapping.dto';
import { ItemCategoryRepository } from './item-category.repository';
import { validateBulkRows } from './item-category.util';

/**
 * 총괄 9회차(R-26) S-11 — 감사 귀속(`LogUserSeq`) 출처를 세션으로 못박았다.
 *
 * 종전: 쓰기 4종이 repo에 `0`을 하드코딩해 넘겼고, repo의 `userSeqOr(0)`이 env
 * `PARTS_CATEGORY_USER_SEQ`(=603)로 대체했다 → **누가 바꿔도 로그가 전부 603**이었다.
 * 지금: `userSeq`가 필수 인자다. 유일한 호출자인 컨트롤러가 `@SessionUserSeq()`로만 채우므로
 * 요청 본문에서 감사 주체를 위조할 경로가 타입 수준에서 존재하지 않는다(본문 DTO에 필드 없음).
 */
@Injectable()
export class ItemCategoryService {
  constructor(private readonly repo: ItemCategoryRepository) {}
  fetchCategories() { return this.repo.fetchCategories(); }
  async createCategory(body: CategoryBodyDto, userSeq: number) {
    const categorySeq = await this.repo.createCategory(body, userSeq);
    return { categorySeq };
  }
  async updateCategory(
    categorySeq: number,
    body: CategoryBodyDto,
    userSeq: number,
  ) {
    await this.repo.updateCategory(categorySeq, body, userSeq);
    return { categorySeq };
  }
  async deleteCategory(categorySeq: number, userSeq: number) {
    await this.repo.deleteCategory(categorySeq, userSeq);
    return { categorySeq };
  }

  async searchItems(q: ItemSearchQueryDto) {
    return this.repo.searchItems({
      query: (q.query ?? '').trim(), categorySeq: q.categorySeq ?? 0,
      unassigned: q.unassigned === '1', page: q.page ?? 1, pageSize: Math.min(q.pageSize ?? 50, 200),
    });
  }
  async assignItems(body: MappingBodyDto, userSeq: number) {
    if (body.items.length === 0 || body.items.length > 500)
      throw new BadRequestException('items는 1~500건이어야 합니다');
    return this.repo.assignItems(body.items.map((i) => ({ itemSeq: i.itemSeq, categorySeq: i.categorySeq ?? null })), userSeq);
  }
  async bulk(body: BulkBodyDto, userSeq: number) {
    if (body.rows.length === 0 || body.rows.length > 5000)
      throw new BadRequestException('rows는 1~5000건이어야 합니다');
    const categories = await this.repo.fetchCategories();
    const categoriesByCode = new Map(categories.map((c) => [c.categoryCode.toUpperCase(), c.categorySeq]));
    const itemsByNo = await this.repo.fetchItemSeqsByNo([...new Set(body.rows.map((r) => r.itemNo.trim()))]);
    const { valid, errors } = validateBulkRows(body.rows, itemsByNo, categoriesByCode);
    if (body.dryRun) return { validCount: valid.length, errors, applied: 0 };
    const applied = await this.repo.bulkAssign(valid.map((v) => ({ itemSeq: v.itemSeq, categorySeq: v.categorySeq })), userSeq);
    return { validCount: valid.length, errors, applied };
  }
}

import { Injectable } from '@nestjs/common';
import { CategoryBodyDto } from './dto/request/category.dto';
import { ItemCategoryRepository } from './item-category.repository';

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
}

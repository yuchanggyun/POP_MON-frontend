import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CategoryBodyDto } from './dto/request/category.dto';
import { BulkBodyDto, ItemSearchQueryDto, MappingBodyDto } from './dto/request/mapping.dto';
import { ItemCategoryService } from './item-category.service';

/** 품목 카테고리 마스터 CRUD + 품목 매핑 (설계 §4) — 쓰기는 전부 트랜잭션+Log */
@ApiTags('Parts Item Category')
@Controller('/api/parts')
export class ItemCategoryController {
  constructor(private readonly service: ItemCategoryService) {}

  @Get('/item-categories') fetchCategories() { return this.service.fetchCategories(); }
  @Post('/item-categories') create(@Body() body: CategoryBodyDto) { return this.service.createCategory(body); }
  @Put('/item-categories/:categorySeq')
  update(@Param('categorySeq', ParseIntPipe) categorySeq: number, @Body() body: CategoryBodyDto) {
    return this.service.updateCategory(categorySeq, body);
  }
  @Delete('/item-categories/:categorySeq')
  remove(@Param('categorySeq', ParseIntPipe) categorySeq: number) { return this.service.deleteCategory(categorySeq); }

  @Get('/item-category-items') searchItems(@Query() q: ItemSearchQueryDto) { return this.service.searchItems(q); }
  @Put('/item-category-items') assignItems(@Body() body: MappingBodyDto) { return this.service.assignItems(body); }
  @Post('/item-category-items/bulk') bulk(@Body() body: BulkBodyDto) { return this.service.bulk(body); }
}

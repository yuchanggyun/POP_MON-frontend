import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CategoryBodyDto } from './dto/request/category.dto';
import { ItemCategoryService } from './item-category.service';

/** 품목 카테고리 마스터 CRUD (설계 §4) — 쓰기는 전부 트랜잭션+Log */
@ApiTags('Parts Item Category')
@Controller('/api/parts/item-categories')
export class ItemCategoryController {
  constructor(private readonly service: ItemCategoryService) {}

  @Get() @ApiOperation({ summary: '카테고리 마스터 목록(+매핑 품목수)' })
  fetchCategories() { return this.service.fetchCategories(); }

  @Post() @ApiOperation({ summary: '카테고리 등록 (MAX+1 채번, 코드 중복 409)' })
  create(@Body() body: CategoryBodyDto) { return this.service.createCategory(body); }

  @Put('/:categorySeq') @ApiOperation({ summary: '카테고리 수정' })
  update(@Param('categorySeq', ParseIntPipe) categorySeq: number, @Body() body: CategoryBodyDto) {
    return this.service.updateCategory(categorySeq, body);
  }

  @Delete('/:categorySeq') @ApiOperation({ summary: '카테고리 삭제 (매핑 존재 시 409)' })
  remove(@Param('categorySeq', ParseIntPipe) categorySeq: number) {
    return this.service.deleteCategory(categorySeq);
  }
}

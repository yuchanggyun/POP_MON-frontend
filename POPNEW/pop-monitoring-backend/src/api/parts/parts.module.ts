import { Module } from '@nestjs/common';
import { ItemCategoryModule } from './item-category/item-category.module';
import { WhStockModule } from './wh-stock/wh-stock.module';

@Module({ imports: [ItemCategoryModule, WhStockModule] })
export class PartsModule {}

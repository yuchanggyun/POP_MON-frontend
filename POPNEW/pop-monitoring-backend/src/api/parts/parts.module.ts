import { Module } from '@nestjs/common';
import { ItemCategoryModule } from './item-category/item-category.module';

@Module({ imports: [ItemCategoryModule] })
export class PartsModule {}

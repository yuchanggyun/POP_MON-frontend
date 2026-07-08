import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { ItemCategoryController } from './item-category.controller';
import { ItemCategoryService } from './item-category.service';
import { ItemCategoryRepository } from './item-category.repository';
import { ItemCategoryProcRepository } from './item-category.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [ItemCategoryController],
  providers: [
    ItemCategoryService,
    { provide: ItemCategoryRepository, useClass: ItemCategoryProcRepository },
  ],
})
export class ItemCategoryModule {}

import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { SvcMenuController } from './menu/svc-menu.controller';
import { SvcMenuService } from './menu/svc-menu.service';
import { SvcMenuRepository } from './menu/svc-menu.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcMenuController],
  providers: [SvcMenuService, SvcMenuRepository],
})
export class SvcModule {}

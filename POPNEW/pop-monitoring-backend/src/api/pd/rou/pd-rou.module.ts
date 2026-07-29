import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdRouItemProcTypeController } from './pd-rou-item-proc-type.controller';
import { PdRouItemProcTypeService } from './pd-rou-item-proc-type.service';
import { PdRouListController } from './pd-rou-list.controller';
import { PdRouListService } from './pd-rou-list.service';
import { PdRouMiscController } from './pd-rou-misc.controller';
import { PdRouMiscService } from './pd-rou-misc.service';

/** ROU(라우팅) 계열 화면 — 품목별 공정흐름/소요자재/워크센터 등이 여기 붙는다. */
@Module({
  imports: [MssqlModule],
  controllers: [
    PdRouItemProcTypeController,
    PdRouListController,
    PdRouMiscController,
  ],
  providers: [
    MetaCrudExecutor,
    PdRouItemProcTypeService,
    PdRouListService,
    PdRouMiscService,
  ],
})
export class PdRouModule {}

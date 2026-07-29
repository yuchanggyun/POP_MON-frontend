import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdProcTypeController } from './pd-proc-type.controller';
import { PdProcTypeService } from './pd-proc-type.service';
import { PdProcTypeEvdmController } from './pd-proc-type-evdm.controller';
import { PdProcTypeEvdmService } from './pd-proc-type-evdm.service';

// 145(표준)와 2002658(EVDM 변형)은 원본이 별개 화면이라 컨트롤러를 나눈다.
// 마스터 조회 SP·ServiceSeq가 같아도 합치지 않는다 — 한쪽만 바뀌면 조용히 어긋난다.
@Module({
  imports: [MssqlModule],
  controllers: [PdProcTypeController, PdProcTypeEvdmController],
  providers: [MetaCrudExecutor, PdProcTypeService, PdProcTypeEvdmService],
})
export class PdProcTypeModule {}

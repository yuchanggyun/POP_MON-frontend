import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';
import { PdBomController } from './pd-bom.controller';
import { PdBomService } from './pd-bom.service';

@Module({
  imports: [MssqlModule],
  controllers: [PdBomController],
  providers: [MetaCrudExecutor, PdBomService],
})
export class PdBomModule {}

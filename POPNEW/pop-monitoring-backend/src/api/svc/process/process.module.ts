import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcProcessController } from './process.controller';
import { SvcProcessService } from './process.service';
import { ProcessWriteRepository } from './process.write.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcProcessController],
  providers: [SvcProcessService, ProcessWriteRepository],
})
export class SvcProcessModule {}

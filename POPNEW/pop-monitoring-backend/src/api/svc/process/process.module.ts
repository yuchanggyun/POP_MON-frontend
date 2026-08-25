import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcProcessController } from './process.controller';
import { SvcProcessQueryRepository } from './process.query.repository';
import { SvcProcessService } from './process.service';
import { ProcessWriteRepository } from './process.write.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcProcessController],
  providers: [SvcProcessService, SvcProcessQueryRepository, ProcessWriteRepository],
})
export class SvcProcessModule {}

import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcReceptionController } from './reception.controller';
import { SvcReceptionService } from './reception.service';
import { SvcReceptionRepository } from './reception.repository';
import { ReceptionWriteRepository } from './reception.write.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcReceptionController],
  providers: [SvcReceptionService, SvcReceptionRepository, ReceptionWriteRepository],
})
export class SvcReceptionModule {}

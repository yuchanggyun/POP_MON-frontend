import { Module } from '@nestjs/common';
import { MssqlModule } from '../../../infra/mssql/mssql.module';
import { SvcLookupController } from './lookup.controller';
import { SvcLookupService } from './lookup.service';
import { SvcLookupRepository } from './lookup.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SvcLookupController],
  providers: [SvcLookupService, SvcLookupRepository],
})
export class SvcLookupModule {}

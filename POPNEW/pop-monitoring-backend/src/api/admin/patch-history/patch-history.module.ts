import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { PatchHistoryController } from './patch-history.controller';
import { PatchHistoryRepository } from './patch-history.repository';
import { PatchHistoryService } from './patch-history.service';

@Module({
  imports: [MssqlModule],
  controllers: [PatchHistoryController],
  providers: [PatchHistoryRepository, PatchHistoryService],
})
export class PatchHistoryModule {}

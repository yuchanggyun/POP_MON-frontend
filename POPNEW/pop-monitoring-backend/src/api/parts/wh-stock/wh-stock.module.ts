import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { WhStockController } from './wh-stock.controller';
import { WhStockService } from './wh-stock.service';
import { WhStockRepository } from './wh-stock.repository';
import { WhStockProcRepository } from './wh-stock.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [WhStockController],
  providers: [WhStockService, { provide: WhStockRepository, useClass: WhStockProcRepository }],
})
export class WhStockModule {}

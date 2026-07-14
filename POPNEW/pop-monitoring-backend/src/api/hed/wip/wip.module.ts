import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { HedWipController } from './wip.controller';
import { HedWipRepository } from './wip.repository';
import { HedWipService } from './wip.service';

@Module({
  imports: [MssqlModule],
  controllers: [HedWipController],
  providers: [HedWipRepository, HedWipService],
})
export class HedWipModule {}

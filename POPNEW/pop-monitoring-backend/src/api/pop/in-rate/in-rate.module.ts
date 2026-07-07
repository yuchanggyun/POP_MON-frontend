import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { PopInRateController } from './in-rate.controller';
import { PopInRateService } from './in-rate.service';
import { PopInRateRepository } from './in-rate.repository';
import { PopInRateProcRepository } from './in-rate.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [PopInRateController],
  providers: [
    PopInRateService,
    PopInRateProcRepository,
    {
      provide: PopInRateRepository,
      useExisting: PopInRateProcRepository,
    },
  ],
})
export class PopInRateModule {}

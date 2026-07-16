import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { PopInRateController } from './in-rate.controller';
import { PopInRateService } from './in-rate.service';
import { PopInRateRepository } from './in-rate.repository';
import { PopInRateProcRepository } from './in-rate.proc.repository';
import { PopInRateQtyRepository } from './in-rate-qty.repository';
import { PopInRateQtyProcRepository } from './in-rate-qty.proc.repository';
import { PopInRateQtyCacheService } from './in-rate-qty.cache.service';
import { PopInRateQtyWarmer } from './in-rate-qty.warmer';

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
    PopInRateQtyProcRepository,
    {
      provide: PopInRateQtyRepository,
      useExisting: PopInRateQtyProcRepository,
    },
    PopInRateQtyCacheService,
    PopInRateQtyWarmer,
  ],
})
export class PopInRateModule {}

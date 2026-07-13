import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { SpeedController } from './speed.controller';
import { SpeedService } from './speed.service';
import { SpeedRepository } from './speed.repository';
import { SpeedDirectRepository } from './speed.direct.repository';

@Module({
  imports: [MssqlModule],
  controllers: [SpeedController],
  providers: [
    SpeedService,
    SpeedDirectRepository,
    {
      provide: SpeedRepository,
      useExisting: SpeedDirectRepository,
    },
  ],
})
export class SpeedModule {}

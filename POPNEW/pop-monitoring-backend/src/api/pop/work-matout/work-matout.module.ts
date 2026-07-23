import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { WorkMatoutController } from './work-matout.controller';
import { WorkMatoutService } from './work-matout.service';
import { WorkMatoutRepository } from './work-matout.repository';
import { WorkMatoutProcRepository } from './work-matout.proc.repository';

@Module({
  imports: [MssqlModule],
  controllers: [WorkMatoutController],
  providers: [
    WorkMatoutService,
    WorkMatoutProcRepository,
    { provide: WorkMatoutRepository, useExisting: WorkMatoutProcRepository },
  ],
})
export class WorkMatoutModule {}

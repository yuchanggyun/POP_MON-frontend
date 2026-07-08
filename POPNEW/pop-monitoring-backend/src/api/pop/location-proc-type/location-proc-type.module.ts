import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { LocationProcTypeController } from './location-proc-type.controller';
import { LocationProcTypeRepository } from './location-proc-type.repository';
import { LocationProcTypeService } from './location-proc-type.service';

@Module({
  imports: [MssqlModule],
  controllers: [LocationProcTypeController],
  providers: [MetaCrudExecutor, LocationProcTypeRepository, LocationProcTypeService],
})
export class LocationProcTypeModule {}

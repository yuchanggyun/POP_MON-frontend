import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { BaseLocationController } from './base-location.controller';
import { BaseLocationRepository } from './base-location.repository';
import { BaseLocationService } from './base-location.service';

@Module({
  imports: [MssqlModule],
  controllers: [BaseLocationController],
  providers: [MetaCrudExecutor, BaseLocationRepository, BaseLocationService],
})
export class BaseLocationModule {}

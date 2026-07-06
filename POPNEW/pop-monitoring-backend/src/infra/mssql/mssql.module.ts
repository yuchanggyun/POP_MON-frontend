import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MssqlService } from './mssql.service';

@Module({
  imports: [ConfigModule],
  providers: [MssqlService],
  exports: [MssqlService],
})
export class MssqlModule {}

import { Module } from '@nestjs/common';
import { TemplateVersionController } from './template-version.controller';
import { TemplateVersionService } from './template-version.service';
import { TemplateVersionRepository } from './template-version.repository';
import { MssqlModule } from 'src/infra/mssql/mssql.module';

@Module({
  imports: [MssqlModule],
  controllers: [TemplateVersionController],
  providers: [TemplateVersionService, TemplateVersionRepository],
  exports: [TemplateVersionService],
})
export class TemplateVersionModule {}

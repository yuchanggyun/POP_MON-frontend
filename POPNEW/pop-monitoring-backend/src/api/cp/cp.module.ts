import { Module } from '@nestjs/common';
import { MonitoringModule } from './assembly/monitoring/monitoring.module';
import { TemplateVersionModule } from './assembly/template-version/template-version.module';

@Module({
  imports: [MonitoringModule, TemplateVersionModule],
})
export class CpModule {}

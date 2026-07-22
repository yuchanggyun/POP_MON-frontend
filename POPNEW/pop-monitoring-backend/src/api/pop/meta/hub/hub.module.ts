import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { HubController } from './hub.controller';
import { HubRepository } from './hub.repository';

// TemplateVer는 자체 모듈이 없는 사이드카 repository라 여기서 직접 provide한다(Task 3 브리프 배선 지침).
@Module({
  imports: [MssqlModule],
  controllers: [HubController],
  providers: [HubRepository, TemplateVerRepository],
})
export class HubModule {}

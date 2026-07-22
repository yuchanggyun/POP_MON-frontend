import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { ApplyController } from './apply.controller';
import { ApplyRepository } from './apply.repository';
import { ApplyService } from './apply.service';

// TemplateVerRepository는 사이드카 직접 provide(StudioModule 선례 동형 — 공유 모듈 export 없음).
@Module({
  imports: [MssqlModule],
  controllers: [ApplyController],
  providers: [ApplyRepository, TemplateVerRepository, ApplyService],
})
export class ApplyModule {}

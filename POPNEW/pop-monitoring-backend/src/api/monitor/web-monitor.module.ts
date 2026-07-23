import { Global, Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { MonitorController } from './monitor.controller';
import { MonitorService } from './monitor.service';
import { MonitorRepository } from './monitor.repository';
import { MonitorProcRepository } from './monitor.proc.repository';

/**
 * 웹 사용/에러 모니터 모듈 (POPNEW 전체 요청·에러 수집 + 조회).
 * ⚠ 기존 `MonitorModule`(AT-waiting, monitor.module.ts)과 별개 — 파일/클래스명을 분리해 공존.
 * @Global: ResponseInterceptor·GlobalExceptionFilter(전역)가 MonitorService를 주입받기 위함.
 */
@Global()
@Module({
  imports: [MssqlModule],
  controllers: [MonitorController],
  providers: [
    MonitorService,
    { provide: MonitorRepository, useClass: MonitorProcRepository },
  ],
  exports: [MonitorService],
})
export class WebMonitorModule {}

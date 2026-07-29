import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ApiModule } from './api/api.module';
import { RequestContextMiddleware } from './common/middlewares/request-context.middleware';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { AppLoggerModule } from './common/logger/logger.module';
import { WebMonitorModule } from './api/monitor/web-monitor.module';
import { assertInstanceContract } from './common/utils/instance-contract.util';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      // 인스턴스 계약 가드: 운영DB(.206)에 붙은 계약 밖 포트 인스턴스가 쓰기 게이트를 켠 채
      // 기동되는 것을 DB 연결(MssqlService.onModuleInit) 이전에 차단한다.
      // validate 는 다른 모듈 초기화보다 먼저 실행된다. (2026-07-29 :3009 사고 대응)
      validate: assertInstanceContract,
    }),
    AppLoggerModule,
    WebMonitorModule,
    ApiModule,
  ],
  controllers: [],
  providers: [RequestContextMiddleware, ResponseInterceptor],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}

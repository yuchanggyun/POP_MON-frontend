import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ApiModule } from './api/api.module';
import { RequestContextMiddleware } from './common/middlewares/request-context.middleware';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { AppLoggerModule } from './common/logger/logger.module';
import { WebMonitorModule } from './api/monitor/web-monitor.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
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

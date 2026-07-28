import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { getRequiredNumber } from './common/utils/config.util';
import { Logger } from 'nestjs-pino';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { MonitorService } from './api/monitor/monitor.service';

class Bootstrap {}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const appLogger = app.get(Logger);
  const config = app.get(ConfigService);

  app.enableShutdownHooks();
  // 엑셀 일괄등록 등 대량 JSON 본문 허용 (기본 100kb → 약 2,000행에서 차단되던 문제 해소)
  app.useBodyParser('json', { limit: '10mb' });
  // Trust proxy 설정 (프록시/LB 환경에서 정확한 클라이언트 IP 추출)
  app.set('trust proxy', true);
  // R-02 (2026-07-28, 총괄아키텍트): `origin: true` + `credentials: true` 조합은 임의 외부 사이트의
  // 스크립트가 사용자의 세션 쿠키를 실은 요청을 이 API에 보낼 수 있게 한다(CSRF). 쓰기 게이트가 9개 열려
  // 있는 현 상태에서는 실피해로 이어질 수 있어 사내망 대역으로 제한한다.
  // 운영 무중단을 위해 현재 실사용 중인 사내 오리진은 전부 허용되도록 대역 기반으로 판정한다.
  // 추가 오리진이 필요하면 .env `CORS_EXTRA_ORIGINS`에 콤마로 나열한다(예: http://foo:3000,http://bar).
  const extraOrigins = (config.get<string>('CORS_EXTRA_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  // 사내망 172.18.x.x / 10.x.x.x / 192.168.x.x + localhost. 포트는 제한하지 않는다.
  const INTERNAL_ORIGIN =
    /^https?:\/\/(localhost|127\.0\.0\.1|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})(:\d+)?$/;
  app.enableCors({
    origin: (origin, cb) => {
      // origin 없음 = 서버간 호출·curl·같은 출처 → 브라우저 CORS 대상 아님, 통과
      if (!origin) return cb(null, true);
      if (INTERNAL_ORIGIN.test(origin) || extraOrigins.includes(origin)) return cb(null, true);
      return cb(null, false); // 예외를 던지지 않고 CORS 헤더만 미부여 (기존 응답 흐름 보존)
    },
    credentials: true, // 쿠키/세션 쓰면 true
    maxAge: 600, // 10분
  });

  app.useLogger(appLogger);
  app.useGlobalPipes(new ValidationPipe({ transform: true }));
  const monitor = app.get(MonitorService);
  app.useGlobalFilters(new GlobalExceptionFilter(appLogger, monitor));
  app.useGlobalInterceptors(app.get(ResponseInterceptor));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('POP Monitoring API')
    .setDescription('')
    .setVersion('1.0')
    .build();
  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('/docs', app, swaggerDocument);

  const port = getRequiredNumber(config, 'PORT');
  await app.listen(port, '0.0.0.0');

  appLogger.log(
    {
      event: 'app.lifecycle',
      operation: 'api_listening',
      host: '0.0.0.0',
      port,
    },
    'API listening',
    Bootstrap.name,
  );
}

void bootstrap();

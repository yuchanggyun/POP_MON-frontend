import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { Logger } from 'nestjs-pino';
import type { Server } from 'http';

describe('Monitoring API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    const appLogger = app.get(Logger);

    app.useLogger(appLogger);
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter(appLogger));
    app.useGlobalInterceptors(app.get(ResponseInterceptor));

    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/cp/assembly/monitoring/realtime returns standard success response', async () => {
    const server = app.getHttpServer() as Server;
    const response = await request(server)
      .get('/api/cp/assembly/monitoring/realtime')
      .expect(200);

    const body = response.body as {
      success: boolean;
      data: {
        driveUnitAssembly: unknown[];
        mainAssembly: unknown[];
      };
      meta: {
        path: string;
        method: string;
        statusCode: number;
      };
    };

    expect(body.success).toBe(true);
    expect(Array.isArray(body.data.driveUnitAssembly)).toBe(true);
    expect(Array.isArray(body.data.mainAssembly)).toBe(true);
    expect(body.meta).toEqual(
      expect.objectContaining({
        path: '/api/cp/assembly/monitoring/realtime',
        method: 'GET',
        statusCode: 200,
      }),
    );
  });
});

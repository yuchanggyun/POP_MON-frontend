import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { AppLoggerModule } from '../../common/logger/logger.module';
import { AuthModule } from './auth.module';
import { AuthController } from './auth.controller';

// AuthModule-scoped 배선 검증. ApiModule/AppModule은 임포트하지 않는다(다른 세션 WIP 회피).
// nestjs-pino LoggerModule은 @Global() 이므로, 여기서 임포트하면 MssqlService가 요구하는
// PinoLogger가 AuthModule 내부(MssqlModule)까지 전파된다 — auth.repository.int.spec.ts처럼
// PinoLogger를 별도 provider로 흉내내지 않고, 실제 AuthModule 파일 그대로를 배선 검증한다.
jest.setTimeout(30000);

describe('auth controller wiring (int)', () => {
  let app: INestApplication | null = null;
  let controller: AuthController;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
        AppLoggerModule,
        AuthModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    controller = moduleRef.get(AuthController);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('실계정 오답 비번 → ok:false BAD_PASSWORD', async () => {
    const r = await controller.verify({ userId: '1109001', password: '__wrong__' });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('BAD_PASSWORD');
    expect(r.user).toBeNull();
  });

  it('미존재 → NO_USER', async () => {
    const r = await controller.verify({ userId: '__no_such__', password: 'x' });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('NO_USER');
  });
});

import { ForbiddenException } from '@nestjs/common';
import { SvcReceptionController } from './reception.controller';
import { SvcReceptionService } from './reception.service';

describe('SvcReceptionController — 쓰기 게이트', () => {
  const originalEnv = process.env.SVC_WRITE_ENABLED;

  afterEach(() => {
    if (originalEnv === undefined) delete process.env.SVC_WRITE_ENABLED;
    else process.env.SVC_WRITE_ENABLED = originalEnv;
  });

  it('SVC_WRITE_ENABLED 미설정 시 save는 항상 403을 던진다', () => {
    delete process.env.SVC_WRITE_ENABLED;
    const controller = new SvcReceptionController({} as SvcReceptionService);
    expect(() => controller.save({})).toThrow(ForbiddenException);
  });

  it('SVC_WRITE_ENABLED=true여도 실제 저장은 구현되지 않아 403을 던진다 (NET-ZERO 전 미구현)', () => {
    process.env.SVC_WRITE_ENABLED = 'true';
    const controller = new SvcReceptionController({} as SvcReceptionService);
    expect(() => controller.save({})).toThrow(ForbiddenException);
  });
});

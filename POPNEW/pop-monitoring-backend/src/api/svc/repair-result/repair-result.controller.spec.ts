import { ForbiddenException } from '@nestjs/common';
import { SvcRepairResultController } from './repair-result.controller';

describe('SvcRepairResultController', () => {
  const originalEnv = process.env.SVC_WRITE_ENABLED;
  afterEach(() => {
    if (originalEnv === undefined) delete process.env.SVC_WRITE_ENABLED;
    else process.env.SVC_WRITE_ENABLED = originalEnv;
  });

  it('save: SVC_WRITE_ENABLED 미설정이면 항상 403 (실제 쓰기 미실행)', () => {
    delete process.env.SVC_WRITE_ENABLED;
    const service = { list: jest.fn() };
    const controller = new SvcRepairResultController(service as never);
    expect(() => controller.save({})).toThrow(ForbiddenException);
  });

  it('save: SVC_WRITE_ENABLED=true 여도 채번 미규명으로 여전히 403', () => {
    process.env.SVC_WRITE_ENABLED = 'true';
    const service = { list: jest.fn() };
    const controller = new SvcRepairResultController(service as never);
    expect(() => controller.save({})).toThrow(ForbiddenException);
  });
});

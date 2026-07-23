import { ForbiddenException } from '@nestjs/common';
import { SvcWarrantyPeriodController } from './warranty-period.controller';

function makeController(update = jest.fn(), remove = jest.fn()) {
  const service = { list: jest.fn(), update, remove };
  return new SvcWarrantyPeriodController(service as never);
}

describe('SvcWarrantyPeriodController write gate', () => {
  const prevEnv = process.env.SVC_WRITE_ENABLED;
  afterEach(() => {
    if (prevEnv === undefined) delete process.env.SVC_WRITE_ENABLED;
    else process.env.SVC_WRITE_ENABLED = prevEnv;
  });

  it('update: SVC_WRITE_ENABLED 미설정 시 403, service.update 미호출', () => {
    delete process.env.SVC_WRITE_ENABLED;
    const update = jest.fn();
    const ctrl = makeController(update);
    expect(() => ctrl.update(1, {})).toThrow(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
  });

  it('remove: SVC_WRITE_ENABLED 미설정 시 403, service.remove 미호출', () => {
    delete process.env.SVC_WRITE_ENABLED;
    const remove = jest.fn();
    const ctrl = makeController(jest.fn(), remove);
    expect(() => ctrl.remove(1)).toThrow(ForbiddenException);
    expect(remove).not.toHaveBeenCalled();
  });
});

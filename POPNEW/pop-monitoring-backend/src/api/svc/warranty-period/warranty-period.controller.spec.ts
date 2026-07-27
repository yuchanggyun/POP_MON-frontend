import { ForbiddenException } from '@nestjs/common';
import { SvcWarrantyPeriodController } from './warranty-period.controller';

function makeController(update = jest.fn(), remove = jest.fn()) {
  const service = { list: jest.fn(), update, remove };
  return new SvcWarrantyPeriodController(service as never);
}

describe('SvcWarrantyPeriodController — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_WARRANTY, Task E1)', () => {
  const prevEnv = process.env.SVC_WRITE_ENABLED_WARRANTY;
  afterEach(() => {
    if (prevEnv === undefined) delete process.env.SVC_WRITE_ENABLED_WARRANTY;
    else process.env.SVC_WRITE_ENABLED_WARRANTY = prevEnv;
  });

  it('update: 게이트 OFF(미설정) 시 403, service.update 미호출', () => {
    delete process.env.SVC_WRITE_ENABLED_WARRANTY;
    const update = jest.fn();
    const ctrl = makeController(update);
    expect(() => ctrl.update(1, {})).toThrow(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
  });

  it('remove: 게이트 OFF(미설정) 시 403, service.remove 미호출', () => {
    delete process.env.SVC_WRITE_ENABLED_WARRANTY;
    const remove = jest.fn();
    const ctrl = makeController(jest.fn(), remove);
    expect(() => ctrl.remove(1)).toThrow(ForbiddenException);
    expect(remove).not.toHaveBeenCalled();
  });

  it('update: 게이트 ON(env stub) 시 service.update를 1회 호출하고 결과를 반환', async () => {
    process.env.SVC_WRITE_ENABLED_WARRANTY = 'true';
    const update = jest.fn().mockResolvedValue({ ok: true });
    const ctrl = makeController(update);
    const dto = {
      assureDateFr: '20260101',
      assureDateTo: '20261231',
      remark: 'r',
      buyerSellDate: '20260101',
      buyerCustSeq: '40131',
    };

    const result = await ctrl.update(10598, dto);

    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(10598, dto);
    expect(result).toEqual({ ok: true });
  });

  it('remove: 게이트 ON(env stub) 시 service.remove를 1회 호출하고 결과를 반환', async () => {
    process.env.SVC_WRITE_ENABLED_WARRANTY = 'true';
    const remove = jest.fn().mockResolvedValue({ ok: true });
    const ctrl = makeController(jest.fn(), remove);

    const result = await ctrl.remove(10598);

    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(10598);
    expect(result).toEqual({ ok: true });
  });
});

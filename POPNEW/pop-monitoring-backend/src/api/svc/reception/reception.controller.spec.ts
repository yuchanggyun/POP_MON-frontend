import { ForbiddenException } from '@nestjs/common';
import { SvcReceptionController } from './reception.controller';
import { SvcReceptionService } from './reception.service';

describe('SvcReceptionController — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_RECEPTION, Task E1)', () => {
  const originalEnv = process.env.SVC_WRITE_ENABLED_RECEPTION;

  afterEach(() => {
    if (originalEnv === undefined) delete process.env.SVC_WRITE_ENABLED_RECEPTION;
    else process.env.SVC_WRITE_ENABLED_RECEPTION = originalEnv;
  });

  it('게이트 OFF(미설정) 시 save는 403을 던지고 service.save는 호출되지 않는다', () => {
    delete process.env.SVC_WRITE_ENABLED_RECEPTION;
    const save = jest.fn();
    const controller = new SvcReceptionController({ save } as unknown as SvcReceptionService);
    expect(() => controller.save({} as never)).toThrow(ForbiddenException);
    expect(save).not.toHaveBeenCalled();
  });

  it('게이트 ON(env stub) 시 service.save를 1회 호출하고 결과를 그대로 반환한다', async () => {
    process.env.SVC_WRITE_ENABLED_RECEPTION = 'true';
    const save = jest.fn().mockResolvedValue({ recvSeq: 999, recvNo: 'SI-999' });
    const controller = new SvcReceptionController({ save } as unknown as SvcReceptionService);
    const body = { custSeq: 127933 } as never;

    const result = await controller.save(body);

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(body);
    expect(result).toEqual({ recvSeq: 999, recvNo: 'SI-999' });
  });
});

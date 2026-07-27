import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { SvcRepairResultController } from './repair-result.controller';

function makeHeader(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    workingTag: 'A' as const,
    recvSeq: 71057,
    workOrderDate: '20260728',
    empSeq: 0,
    itemSeq: 213375,
    laborCost: 0,
    isFinish: '0',
    finishDate: '        ',
    chargeType: 1061002,
    custSeq: 0,
    ...overrides,
  };
}

function makeItem(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    workingTag: 'A' as const,
    itemSeq: 542482,
    qty: 2,
    price: 0,
    curAmt: 0,
    curVat: 0,
    totalAmt: 0,
    umOutType: 8025025,
    ...overrides,
  };
}

describe('SvcRepairResultController — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_REPAIR_RESULT, Task E1)', () => {
  const originalEnv = process.env.SVC_WRITE_ENABLED_REPAIR_RESULT;
  afterEach(() => {
    if (originalEnv === undefined) delete process.env.SVC_WRITE_ENABLED_REPAIR_RESULT;
    else process.env.SVC_WRITE_ENABLED_REPAIR_RESULT = originalEnv;
  });

  it('게이트 OFF(미설정) 시 save는 403, service.save 미호출', () => {
    delete process.env.SVC_WRITE_ENABLED_REPAIR_RESULT;
    const save = jest.fn();
    const controller = new SvcRepairResultController({ list: jest.fn(), save } as never);
    expect(() => controller.save({ header: makeHeader() } as never)).toThrow(ForbiddenException);
    expect(save).not.toHaveBeenCalled();
  });

  it("게이트 ON + header.workingTag='A' 시 service.save를 1회 호출하고 결과를 그대로 반환", async () => {
    process.env.SVC_WRITE_ENABLED_REPAIR_RESULT = 'true';
    const save = jest.fn().mockResolvedValue({ workProgressSeq: 15, items: [{ workProgressSerl: 1 }] });
    const controller = new SvcRepairResultController({ list: jest.fn(), save } as never);
    const body = { header: makeHeader(), items: [makeItem()] };

    const result = await controller.save(body as never);

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(body);
    expect(result).toEqual({ workProgressSeq: 15, items: [{ workProgressSerl: 1 }] });
  });

  it("게이트 ON이어도 header.workingTag != 'A'면 400, service.save 미호출", () => {
    process.env.SVC_WRITE_ENABLED_REPAIR_RESULT = 'true';
    const save = jest.fn();
    const controller = new SvcRepairResultController({ list: jest.fn(), save } as never);

    expect(() =>
      controller.save({
        header: makeHeader({ workingTag: 'U', workProgressSeq: 15 }),
      } as never),
    ).toThrow(BadRequestException);
    expect(save).not.toHaveBeenCalled();
  });

  it("게이트 ON이어도 품목 workingTag != 'A'면 400, service.save 미호출", () => {
    process.env.SVC_WRITE_ENABLED_REPAIR_RESULT = 'true';
    const save = jest.fn();
    const controller = new SvcRepairResultController({ list: jest.fn(), save } as never);
    const body = {
      header: makeHeader(),
      items: [makeItem({ workingTag: 'U', workProgressSerl: 1 })],
    };

    expect(() => controller.save(body as never)).toThrow(BadRequestException);
    expect(save).not.toHaveBeenCalled();
  });
});

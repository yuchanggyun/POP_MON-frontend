import { BadRequestException } from '@nestjs/common';
import { HedWorkerStatusController } from './worker-status.controller';
import { HedWorkerStatusService } from './worker-status.service';
import { HedTimeGapService } from './time-gap.service';

describe('HedWorkerStatusController', () => {
  const svc = {
    getWorkerStatus: jest.fn().mockResolvedValue({ ok: true }),
  } as unknown as HedWorkerStatusService;
  const gapSvc = { getTimeGap: jest.fn() } as unknown as HedTimeGapService;
  const ctrl = new HedWorkerStatusController(svc, gapSvc);

  beforeEach(() => jest.clearAllMocks());

  it('정상: bu 소문자 정규화 + 서비스 위임', async () => {
    await ctrl.workerStatus('FE', '20260707', '20260713');
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(svc.getWorkerStatus).toHaveBeenCalledWith(
      'fe',
      '20260707',
      '20260713',
    );
  });

  it.each([
    ['dr', '20260701', '20260713'], // 지원 외 사업부
    ['fe', '2026071', '20260713'], // from 형식
    ['fe', '20260713', '20260701'], // from > to
    ['fe', '20260101', '20260713'], // 92일 초과(193일)
    ['fe', undefined, '20260713'], // from 누락
    ['fe', '20260701', undefined], // to 누락
    [undefined, '20260701', '20260713'], // bu 누락
  ])('4xx: bu=%s from=%s to=%s', (bu, from, to) => {
    expect(() => ctrl.workerStatus(bu, from, to)).toThrow(BadRequestException);
  });
});

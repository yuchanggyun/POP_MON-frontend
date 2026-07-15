import { BadRequestException } from '@nestjs/common';
import { HedWorkerStatusController } from './worker-status.controller';
import { HedWorkerStatusService } from './worker-status.service';
import { HedTimeGapService } from './time-gap.service';

describe('HedWorkerStatusController — time-gap', () => {
  const wsSvc = {
    getWorkerStatus: jest.fn(),
  } as unknown as HedWorkerStatusService;
  const gapSvc = {
    getTimeGap: jest.fn().mockResolvedValue({ ok: true }),
  } as unknown as HedTimeGapService;
  const ctrl = new HedWorkerStatusController(wsSvc, gapSvc);

  beforeEach(() => jest.clearAllMocks());

  it('정상: bu 소문자 정규화 + 서비스 위임', async () => {
    await ctrl.timeGap('FE', '20260714');
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(gapSvc.getTimeGap).toHaveBeenCalledWith('fe', '20260714');
  });

  it.each([
    ['dr', '20260714'], // 지원 외 사업부
    [undefined, '20260714'], // bu 누락
    ['fe', undefined], // date 누락
    ['fe', '2026071'], // 형식 오류
    ['fe', '20260230'], // 실존하지 않는 날짜
  ])('4xx: bu=%s date=%s', (bu, date) => {
    expect(() => ctrl.timeGap(bu as string, date as string)).toThrow(
      BadRequestException,
    );
  });

  it('4xx: 미래 날짜 거부', () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const future = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    expect(() => ctrl.timeGap('fe', future)).toThrow(BadRequestException);
  });

  it('오늘 날짜는 허용', async () => {
    const d = new Date();
    const today = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    await ctrl.timeGap('fe', today);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(gapSvc.getTimeGap).toHaveBeenCalledWith('fe', today);
  });
});

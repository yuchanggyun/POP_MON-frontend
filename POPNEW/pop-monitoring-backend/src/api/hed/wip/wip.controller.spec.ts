import { BadRequestException } from '@nestjs/common';
import { HedWipController } from './wip.controller';
import { HedWipService } from './wip.service';

const svcMock = () =>
  ({ getWip: jest.fn().mockResolvedValue({ bu: 'fe' }) }) as unknown as HedWipService;

describe('HedWipController', () => {
  it('bu 화이트리스트: 누락/이상값/배열은 400', () => {
    const c = new HedWipController(svcMock());
    expect(() => c.wip(undefined)).toThrow(BadRequestException);
    expect(() => c.wip('')).toThrow(BadRequestException);
    expect(() => c.wip('dr')).toThrow(BadRequestException);
    // ?bu=fe&bu=cp 처럼 중복 키가 배열로 파싱되는 경우 — 500이 아닌 400이어야 함
    expect(() => c.wip(['fe', 'cp'] as unknown as string)).toThrow(BadRequestException);
  });

  it('정상 bu는 소문자 정규화 후 서비스 위임', async () => {
    const svc = svcMock();
    const c = new HedWipController(svc);
    await c.wip('FE');
    expect(svc.getWip).toHaveBeenCalledWith('fe');
    await c.wip('at');
    expect(svc.getWip).toHaveBeenCalledWith('at');
  });
});

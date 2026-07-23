import {
  ArgumentsHost,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Logger } from 'nestjs-pino';
import { GlobalExceptionFilter } from './global-exception.filter';
import { MonitorService } from '../../api/monitor/monitor.service';

const loggerStub = () =>
  ({ error: jest.fn(), warn: jest.fn(), log: jest.fn() }) as unknown as Logger;

const monitorStub = () =>
  ({ record: jest.fn() }) as unknown as MonitorService;

const makeRes = () => {
  const res = { headersSent: false } as unknown as Response & {
    status: jest.Mock;
    json: jest.Mock;
  };
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

const makeReq = (over: Partial<Request> = {}): Request =>
  ({
    requestId: 'req-1',
    method: 'GET',
    url: '/api/hed/wip?bu=fe',
    path: '/api/hed/wip',
    baseUrl: '',
    route: { path: '/api/hed/wip' },
    ...over,
  }) as unknown as Request;

const makeHost = (req: Request, res: Response): ArgumentsHost =>
  ({
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  }) as unknown as ArgumentsHost;

describe('GlobalExceptionFilter — 5xx 정보 노출 차단', () => {
  it('non-HttpException(500): raw 오류 message를 응답에 노출하지 않고 generic 마스킹, 로그엔 원문 보존', () => {
    const logger = loggerStub();
    const filter = new GlobalExceptionFilter(logger, monitorStub());
    const res = makeRes();
    const secret = 'DB error: server=172.18.100.206;pwd=hunter2;table _TCAUser';

    filter.catch(new Error(secret), makeHost(makeReq(), res));

    expect(res.status).toHaveBeenCalledWith(500);
    const body = res.json.mock.calls[0][0];
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(body.error.message).toBe('Internal server error');
    // 응답 본문 어디에도 내부 상세가 새지 않아야 함
    expect(JSON.stringify(body)).not.toContain('172.18.100.206');
    expect(JSON.stringify(body)).not.toContain('hunter2');
    expect(JSON.stringify(body)).not.toContain('_TCAUser');
    // 서버 로그에는 원문 보존(운영 디버깅용)
    const logged = JSON.stringify((logger.error as jest.Mock).mock.calls);
    expect(logged).toContain(secret);
    // meta는 마스킹과 무관하게 그대로 유지
    expect(body.meta).toEqual(
      expect.objectContaining({
        requestId: 'req-1',
        method: 'GET',
        statusCode: 500,
        path: '/api/hed/wip?bu=fe',
      }),
    );
  });

  it('5xx HttpException(InternalServerError)도 클라이언트 message 마스킹', () => {
    const filter = new GlobalExceptionFilter(loggerStub(), monitorStub());
    const res = makeRes();

    filter.catch(
      new InternalServerErrorException('leaky detail xyz'),
      makeHost(makeReq(), res),
    );

    expect(res.status).toHaveBeenCalledWith(500);
    const body = res.json.mock.calls[0][0];
    expect(body.error.message).toBe('Internal server error');
    expect(body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(JSON.stringify(body)).not.toContain('leaky detail xyz');
  });

  it('4xx: 의도된 클라이언트 메시지는 그대로 보존(회귀 가드)', () => {
    const filter = new GlobalExceptionFilter(loggerStub(), monitorStub());
    const res = makeRes();

    filter.catch(
      new BadRequestException('bu must be fe, cp or at'),
      makeHost(makeReq(), res),
    );

    expect(res.status).toHaveBeenCalledWith(400);
    const body = res.json.mock.calls[0][0];
    expect(body.error.code).toBe('BAD_REQUEST');
    expect(body.error.message).toBe('bu must be fe, cp or at');
  });
});

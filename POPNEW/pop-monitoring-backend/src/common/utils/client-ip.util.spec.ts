import type { Request } from 'express';
import type { Socket } from 'net';
import { extractClientIp } from './client-ip.util';

type RequestOverrides = Partial<Omit<Request, 'socket'>> & {
  socket?: Partial<Socket>;
};

const makeRequest = (overrides: RequestOverrides): Request => {
  const socket = (overrides.socket ?? {}) as Socket;

  return {
    headers: {},
    ...overrides,
    socket,
  } as Request;
};

describe('extractClientIp', () => {
  it('uses the first x-forwarded-for entry when present', () => {
    const req = makeRequest({
      headers: { 'x-forwarded-for': '1.1.1.1, 2.2.2.2' },
      ip: '9.9.9.9',
      socket: { remoteAddress: '5.5.5.5' },
    });

    expect(extractClientIp(req)).toBe('1.1.1.1');
  });

  it('falls back to req.ip when x-forwarded-for is missing', () => {
    const req = makeRequest({
      ip: '3.3.3.3',
      socket: { remoteAddress: '5.5.5.5' },
    });

    expect(extractClientIp(req)).toBe('3.3.3.3');
  });

  it('falls back to socket remoteAddress when req.ip is empty', () => {
    const req = makeRequest({
      ip: '',
      socket: { remoteAddress: '4.4.4.4' },
    });

    expect(extractClientIp(req)).toBe('4.4.4.4');
  });
});

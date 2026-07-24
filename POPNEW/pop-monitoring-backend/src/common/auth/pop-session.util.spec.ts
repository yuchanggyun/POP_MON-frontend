import { createHmac } from 'crypto';
import { verifyPopSession } from './pop-session.util';

const SECRET = 'test-secret-123';
function sign(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

describe('verifyPopSession', () => {
  const OLD = process.env.POPNEW_SESSION_SECRET;
  beforeAll(() => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
  });
  afterAll(() => {
    process.env.POPNEW_SESSION_SECRET = OLD;
  });
  const payload = { userSeq: 603, userName: 'T10', userType: null, empSeq: 0 };

  it('유효 토큰 → payload', () => {
    expect(verifyPopSession(sign(payload))).toEqual(payload);
  });
  it('변조 sig → null', () => {
    expect(verifyPopSession(sign(payload).slice(0, -3) + 'AAA')).toBeNull();
  });
  it('body 변조(같은 sig) → null', () => {
    const [, sig] = sign(payload).split('.');
    const otherBody = Buffer.from(
      JSON.stringify({ ...payload, userSeq: 999 }),
      'utf8',
    ).toString('base64url');
    expect(verifyPopSession(`${otherBody}.${sig}`)).toBeNull();
  });
  it('누락/형식오류 → null', () => {
    expect(verifyPopSession(undefined)).toBeNull();
    expect(verifyPopSession('')).toBeNull();
    expect(verifyPopSession('nodot')).toBeNull();
    expect(verifyPopSession('a.b.c')).toBeNull();
  });
  it('시크릿 불일치 → null', () => {
    const t = sign(payload);
    process.env.POPNEW_SESSION_SECRET = 'wrong';
    expect(verifyPopSession(t)).toBeNull();
    process.env.POPNEW_SESSION_SECRET = SECRET;
  });
});

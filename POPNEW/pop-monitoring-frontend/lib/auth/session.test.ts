import { beforeAll, describe, it, expect } from 'vitest';
import { signSession, verifySession } from './session';

beforeAll(() => { process.env.POPNEW_SESSION_SECRET = 'test-secret-please-change'; });

const payload = { userSeq: 603, userName: '유창균', userType: '0', empSeq: 10 };

describe('session sign/verify', () => {
  it('정상 왕복 — 서명 후 검증 시 원 페이로드', async () => {
    const token = await signSession(payload);
    expect(token).toContain('.');
    expect(await verifySession(token)).toEqual(payload);
  });
  it('시그니처 위조 거부', async () => {
    const token = await signSession(payload);
    const [body] = token.split('.');
    expect(await verifySession(`${body}.deadbeef`)).toBeNull();
  });
  it('본문 변조 거부', async () => {
    const token = await signSession(payload);
    const [, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...payload, userSeq: 1 })).toString('base64url');
    expect(await verifySession(`${forged}.${sig}`)).toBeNull();
  });
  it('빈/형식오류 토큰 → null', async () => {
    expect(await verifySession(undefined)).toBeNull();
    expect(await verifySession('nodot')).toBeNull();
  });
  it('한글 userName 유니코드 왕복', async () => {
    const token = await signSession({ ...payload, userName: '홍길동' });
    expect((await verifySession(token))?.userName).toBe('홍길동');
  });
  it('POPNEW_SESSION_SECRET 미설정 시 sign/verify 모두 throw (조용한 null 아님)', async () => {
    const saved = process.env.POPNEW_SESSION_SECRET;
    const validToken = await signSession(payload); // signed while secret present
    delete process.env.POPNEW_SESSION_SECRET;
    try {
      await expect(signSession(payload)).rejects.toThrow();
      await expect(verifySession(validToken)).rejects.toThrow();
    } finally {
      process.env.POPNEW_SESSION_SECRET = saved;
    }
  });
  it('userType null 왕복', async () => {
    const token = await signSession({ ...payload, userType: null });
    expect((await verifySession(token))?.userType).toBeNull();
  });
  it('세그먼트 3개 이상 토큰 → null', async () => {
    const token = await signSession(payload);
    expect(await verifySession(`${token}.extra`)).toBeNull();
  });
});

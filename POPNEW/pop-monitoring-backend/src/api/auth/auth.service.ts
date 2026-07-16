import { Injectable } from '@nestjs/common';
import { AuthRepository, AuthUserRow } from './auth.repository';
import { hashPassword } from '../../common/utils/pwd-hash.util';

export type VerifyReason = 'NO_USER' | 'SUSPENDED' | 'EXPIRED' | 'BAD_PASSWORD' | 'BAD_INPUT' | 'OK';

export interface VerifyResult {
  ok: boolean;
  reason: VerifyReason;
  user: { userSeq: number; userName: string; userType: string | null; empSeq: number } | null;
}

function isExpired(userlimitDate: string, now: Date): boolean {
  if (!/^\d{8}$/.test(userlimitDate) || userlimitDate === '00000000') return false;
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  return userlimitDate < ymd;
}

@Injectable()
export class AuthService {
  constructor(private readonly repo: AuthRepository) {}

  async verify(userId: string, password: string): Promise<VerifyResult> {
    const fail = (reason: VerifyReason): VerifyResult => ({ ok: false, reason, user: null });
    if (!userId || !password) return fail('BAD_INPUT');

    const u: AuthUserRow | null = await this.repo.findUser(1, userId);
    if (!u) return fail('NO_USER');
    if (u.loginStatus === 3) return fail('SUSPENDED');
    if (isExpired(u.userlimitDate, new Date())) return fail('EXPIRED');
    if (hashPassword(password) !== u.loginPwd) return fail('BAD_PASSWORD');

    return {
      ok: true,
      reason: 'OK',
      user: { userSeq: u.userSeq, userName: u.userName, userType: u.userType, empSeq: u.empSeq },
    };
  }
}

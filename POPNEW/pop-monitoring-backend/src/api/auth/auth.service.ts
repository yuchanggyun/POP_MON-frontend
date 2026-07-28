import { Injectable } from '@nestjs/common';
import { AuthRepository, AuthUserRow } from './auth.repository';
import { hashPassword } from '../../common/utils/pwd-hash.util';

export type VerifyReason = 'NO_USER' | 'SUSPENDED' | 'EXPIRED' | 'BAD_PASSWORD' | 'BAD_INPUT' | 'OK';

export interface VerifyResult {
  ok: boolean;
  reason: VerifyReason;
  user: { userSeq: number; userName: string; userType: string | null; empSeq: number } | null;
}

// 영구정지 판정 코드 — 원 ERP SP `_SCAGetLogin` 160행 계약 그대로:
//   IF @wLoginStatus = 3 OR @wLoginStatus = 18004  -- 영구정지된 사용자
// 3은 레거시 값(운영 _TCAUser 실측 0건), 18004는 `_TCAMinor`(MajorSeq=18) '영구중지' 실코드(실측 817건).
// ※ 18004 누락 시 영구중지 계정 817건이 정지 검사를 통과한다. 확인 2026-07-28 ERP-DB-MAIN/EVDM.
export const SUSPENDED_LOGIN_STATUSES: readonly number[] = Object.freeze([3, 18004]);

export function isSuspendedLoginStatus(loginStatus: number | null | undefined): boolean {
  return loginStatus != null && SUSPENDED_LOGIN_STATUSES.includes(Number(loginStatus));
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
    if (isSuspendedLoginStatus(u.loginStatus)) return fail('SUSPENDED');
    if (isExpired(u.userlimitDate, new Date())) return fail('EXPIRED');
    if (hashPassword(password) !== u.loginPwd) return fail('BAD_PASSWORD');

    return {
      ok: true,
      reason: 'OK',
      user: { userSeq: u.userSeq, userName: u.userName, userType: u.userType, empSeq: u.empSeq },
    };
  }
}

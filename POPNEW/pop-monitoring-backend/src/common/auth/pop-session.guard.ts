import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  verifyPopSession,
  popSessionKind,
  PopSessionKind,
} from './pop-session.util';
import { POP_ALLOW_KIOSK } from './allow-kiosk.decorator';
import { POP_ALLOW_OUTSRC } from './allow-outsrc.decorator';

/**
 * 비로그인 세션 종류별 허용 메타데이터 키 — **기본값이 「거부」다.**
 * 새 종류를 PopNonLoginSession 에 추가하고 여기 등재하지 않으면 tsc 에러가 난다.
 */
const ALLOW_KEY_BY_KIND: Record<Exclude<PopSessionKind, 'login'>, string> = {
  kiosk: POP_ALLOW_KIOSK,
  outsrc: POP_ALLOW_OUTSRC,
};

const COOKIE_NAME = 'pop_sess';

function readCookie(
  header: string | undefined,
  name: string,
): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

/**
 * pop_sess 쿠키(HMAC 서명)를 검증해 요청에 세션을 부착한다. link-execute 등 신원이
 * 필요한 관리자 쓰기에만 적용(전역 미적용 — POPNEW RBAC 부재는 별도 과제).
 * 성공 시 req.popSession = PopSessionPayload, 실패 시 401.
 *
 * 단말세션(payload.kiosk): 라인 전용 페이지가 자동 발급하는 세션. @AllowKiosk() 핸들러에서만 통과하고
 * 그 외 핸들러에서는 401 — 라인 단말이 관리 쓰기(공정흐름 chk, 메타 CRUD 등)에 닿지 못하게 한다.
 */
@Injectable()
export class PopSessionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector = new Reflector()) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const session = verifyPopSession(
      readCookie(req.headers?.cookie, COOKIE_NAME),
    );
    if (!session) throw new UnauthorizedException('로그인이 필요합니다.');

    let kind: PopSessionKind;
    try {
      kind = popSessionKind(session);
    } catch {
      // 복수 클레임(위조·버그) — 조용히 한쪽으로 판정하지 않고 거부한다
      throw new UnauthorizedException('로그인이 필요합니다.');
    }
    if (kind !== 'login') {
      const allow = this.reflector.getAllAndOverride<boolean>(
        ALLOW_KEY_BY_KIND[kind],
        [context.getHandler(), context.getClass()],
      );
      if (!allow) throw new UnauthorizedException('로그인이 필요합니다.');
    }
    req.popSession = session;
    return true;
  }
}

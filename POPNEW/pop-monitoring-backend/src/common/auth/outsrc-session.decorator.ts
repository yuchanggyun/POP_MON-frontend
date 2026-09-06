import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { PopOutsrcSession } from './pop-session.util';

export type OutsrcContext = PopOutsrcSession['outsrc'];

/**
 * PopSessionGuard 통과 후 `req.popSession.outsrc` 를 주입한다.
 *
 * ★ 여기서 오는 값(slug·vendorKey·procLocSeq)은 **서버가 세션에 넣은 것**이며
 *   요청 body·query 에서 오지 않는다. 외주 화면이 자기 업체·구역을 주장할 수 없어야
 *   귀속과 구역 격리가 성립한다.
 *
 * 가드가 `@AllowOutsrc()` 없는 핸들러에서 외주 세션을 이미 401 로 막지만,
 * 데코레이터를 로그인 세션 핸들러에 잘못 붙이는 실수를 대비해 여기서도 fail-closed 한다.
 */
export const OutsrcCtx = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): OutsrcContext => {
    const req = ctx.switchToHttp().getRequest();
    const outsrc = req.popSession?.outsrc as OutsrcContext | undefined;
    if (!outsrc || typeof outsrc.procLocSeq !== 'number' || !outsrc.vendorKey) {
      throw new UnauthorizedException('외주 세션이 아닙니다.');
    }
    return outsrc;
  },
);

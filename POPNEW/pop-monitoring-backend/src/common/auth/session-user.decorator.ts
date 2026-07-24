import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** PopSessionGuard 통과 후 req.popSession.userSeq를 주입한다(세션 출처 — body 미신뢰). */
export const SessionUserSeq = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number => {
    const req = ctx.switchToHttp().getRequest();
    return req.popSession.userSeq as number;
  },
);

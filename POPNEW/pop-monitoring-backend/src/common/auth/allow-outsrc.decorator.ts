import { SetMetadata } from '@nestjs/common';

export const POP_ALLOW_OUTSRC = 'popAllowOutsrc';

/**
 * CP 붐제관 외주 전용 페이지의 자동 세션(pop_sess payload.outsrc)을 이 핸들러에서 허용한다.
 * PopSessionGuard 는 외주 세션을 기본 거부하고, 이 메타데이터가 있는 핸들러만 통과시킨다.
 *
 * ⛔ `@AllowKiosk` 를 외주에 재사용하지 않는다 — 재사용하면 라인 단말용 7경로
 *    (`/downtime`·`/multi/action` 포함)가 그대로 외주에 열린다. 두 종류는 허용 집합이 다르다.
 *
 * 대상: `/api/outsrc/*` 의 조회·실적 쓰기만. 발행(`/issue`)·취소·매핑에는 붙이지 않는다.
 */
export const AllowOutsrc = () => SetMetadata(POP_ALLOW_OUTSRC, true);

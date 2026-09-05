import { SetMetadata } from '@nestjs/common';

export const POP_ALLOW_KIOSK = 'popAllowKiosk';

/**
 * 라인 전용 페이지의 자동 단말세션(pop_sess payload.kiosk=라인키)을 이 핸들러에서 허용한다.
 * PopSessionGuard는 kiosk 세션을 기본 거부하고, 이 메타데이터가 있는 핸들러만 통과시킨다.
 * 대상: pop-work-entry 현장 실적 쓰기 7경로. 관리 화면(공정흐름 chk 등)에는 붙이지 않는다.
 */
export const AllowKiosk = () => SetMetadata(POP_ALLOW_KIOSK, true);

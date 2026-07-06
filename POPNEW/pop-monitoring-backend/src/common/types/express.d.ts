/**
 * Express Request 타입 확장
 * 미들웨어에서 추가하는 커스텀 속성 정의
 */
import 'express-serve-static-core';

declare module 'express-serve-static-core' {
  interface Request {
    /** 요청 고유 ID (UUID) */
    requestId?: string;
    /** pino request id */
    id?: string;
    /** 클라이언트 IP 주소 */
    clientIp?: string;
  }
}

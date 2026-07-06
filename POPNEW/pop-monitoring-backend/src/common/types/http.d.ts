/**
 * Node IncomingMessage 타입 확장
 * nestjs-pino customProps에서 참조하는 커스텀 속성 정의
 */
import 'http';

declare module 'http' {
  interface IncomingMessage {
    requestId?: string;
    id?: string | number;
  }
}

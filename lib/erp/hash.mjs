// K-System 클라이언트 비밀번호 해시 재현.
// Task 1 판별기로 확정한 변형을 아래 상수로 고정한다.
//   ENC:  'utf16le'(.NET Encoding.Unicode 관행) | 'utf8'
//   CASE: 'lower' | 'upper'
import crypto from 'node:crypto';

const ENC = 'utf16le';
const CASE = 'lower';

export function hashPassword(plain) {
  if (typeof plain !== 'string') throw new Error('hashPassword: string required');
  const hex = crypto.createHash('sha512').update(Buffer.from(plain, ENC)).digest('hex');
  return CASE === 'upper' ? hex.toUpperCase() : hex;
}

import { createHash } from 'node:crypto';

// K-System 클라이언트(.NET) 비밀번호 해시 재현: SHA-512(UTF-16LE) 소문자 hex, 솔트 없음.
// 루트앱 frontend/lib/erp/hash.mjs 와 동일 변형.
export function hashPassword(plain: string): string {
  if (typeof plain !== 'string') throw new Error('hashPassword: string required');
  return createHash('sha512').update(Buffer.from(plain, 'utf16le')).digest('hex');
}

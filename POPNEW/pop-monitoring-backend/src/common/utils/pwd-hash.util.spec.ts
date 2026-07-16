import { hashPassword } from './pwd-hash.util';

describe('hashPassword', () => {
  it('sha512(utf16le) 소문자 hex 128자를 반환한다', () => {
    // 루트앱 lib/erp/hash.mjs 와 동일 변형(utf16le/lower)의 알려진 벡터
    const h = hashPassword('a');
    expect(h).toHaveLength(128);
    expect(h).toBe(h.toLowerCase());
    // 'a'(0x61 0x00 UTF-16LE) 의 SHA-512
    expect(h).toBe(
      '5c2ca3d50f46ece6066c53bd1a490cbe5f72d2738ae9417332e91e5c3f75205c' +
      '639d71a9a41d67d965fa137dddf439e0ab9443a6ea44915e90d8b5b566d1c076',
    );
  });

  it('문자열이 아니면 throw', () => {
    // @ts-expect-error 런타임 가드 확인
    expect(() => hashPassword(123)).toThrow();
  });
});

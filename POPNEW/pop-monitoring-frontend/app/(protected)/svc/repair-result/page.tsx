import Client from './Client';
import { getSessionUserSeq } from '../_lib/menu-fetch';

export const metadata = { title: '서비스정비처리결과 | SVC' };

// 서버 컴포넌트 — 세션 userSeq(감사 귀속, E2 개방 전 수정 FIX2)를 읽어 Client에 내려준다.
// :3003은 무인증(LAN 신뢰)이라 브라우저가 HttpOnly 세션 쿠키를 못 읽으므로 서버가 대신 읽는다.
export default async function Page() {
  const userSeq = await getSessionUserSeq();
  return <Client userSeq={userSeq} />;
}

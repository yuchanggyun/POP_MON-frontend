import Client from './Client';
import { getSessionUserSeq } from '../_lib/menu-fetch';

export const metadata = { title: '서비스처리 | SVC' };

// 서버 컴포넌트 — 세션 userSeq(감사 귀속)를 읽어 Client에 내려준다(reception 패턴 동일).
export default async function Page() {
  const userSeq = await getSessionUserSeq();
  return <Client userSeq={userSeq} />;
}

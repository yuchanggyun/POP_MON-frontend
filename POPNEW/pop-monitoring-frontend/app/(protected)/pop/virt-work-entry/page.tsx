// app/(protected)/pop/virt-work-entry/page.tsx
//
// ⚠ 브리프 §Step2 원안 대비 수정: 원안은 인자 없는 동기 컴포넌트였으나, 백엔드 쓰기 DTO
// (work-save/worker-save/issue/cancel/map)가 전부 `userSeq: number`를 필수(@IsInt())로
// 요구한다(pop-monitoring-backend .../dto/request/write.dto.ts). work-entry 화면은 쓰기
// 호출에 userSeq를 아예 쓰지 않아 참고할 기존 소스가 없었고, 세션 쿠키(pop_sess)는
// httpOnly라 클라이언트에서 직접 읽을 수 없다. 대신 루트 `app/page.tsx`와 동일하게
// 서버 컴포넌트에서 cookies()+verifySession()으로 세션을 해석해 Client에 prop으로 내려준다
// (설계 스펙 §3.1 "로그인 세션(pop_sess) 필수" · §5 "모든 쓰기에 로그인 세션 UserSeq 기록"과
// 부합). middleware.ts가 이미 이 경로 전체를 세션 게이팅하므로 session은 통상 존재하지만,
// 방어적으로 0 폴백을 둔다(경계 검증 원칙).
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '@/lib/auth/session';
import Client from './Client';

export const metadata = { title: '가상 작업지시 실적등록' };

export default async function Page() {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  return <Client userSeq={session?.userSeq ?? 0} />;
}

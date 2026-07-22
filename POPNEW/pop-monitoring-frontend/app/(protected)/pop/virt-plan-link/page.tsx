// app/(protected)/pop/virt-plan-link/page.tsx
//
// ../virt-work-entry/page.tsx와 동일 패턴: 쓰기 DTO(link-execute)가 userSeq: number를
// 필수(@IsInt())로 요구하고, 세션 쿠키(pop_sess)는 httpOnly라 클라이언트에서 직접 읽을 수
// 없으므로 서버 컴포넌트에서 cookies()+verifySession()으로 세션을 해석해 Client에 내려준다.
// middleware.ts가 이미 이 경로 전체를 세션 게이팅하므로 session은 통상 존재하지만,
// 방어적으로 0 폴백을 둔다(경계 검증 원칙).
import { cookies } from "next/headers";
import { verifySession, SESSION_COOKIE } from "@/lib/auth/session";
import Client from "./Client";

export const metadata = { title: "가상지시 계획연결(관리자)" };

export default async function Page() {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  return <Client userSeq={session?.userSeq ?? 0} />;
}

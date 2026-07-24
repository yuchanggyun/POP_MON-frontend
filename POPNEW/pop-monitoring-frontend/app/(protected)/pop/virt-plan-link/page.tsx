// app/(protected)/pop/virt-plan-link/page.tsx
//
// userSeq는 더 이상 클라이언트로 내려보내지 않는다 — link-execute는 백엔드 PopSessionGuard가
// pop_sess 쿠키(credentials:include)를 검증해 세션에서 userSeq를 유도한다(감사 위조 방지).
// middleware.ts가 이미 이 경로 전체를 세션 게이팅한다.
import Client from "./Client";

export const metadata = { title: "가상지시 계획연결(관리자)" };

export default function Page() {
  return <Client />;
}

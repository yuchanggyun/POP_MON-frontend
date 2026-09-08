import type { NextConfig } from "next";

/**
 * ★ 격리 빌드 지원 — `NEXT_DIST_DIR` (2026-07-31)
 *
 * `:3002`는 `next start`(프로덕션 빌드)로 뜨고 `.next`를 그대로 서빙한다.
 * 그래서 `next build`를 맨몸으로 돌리면 **서빙 중인 `.next`를 덮어쓰며 빌드**하게 되고,
 * 빌드가 실패하면 운영이 깨진 산출물만 남는다(롤백 지점도 없다).
 *
 * 백엔드가 `tsconfig.isolated.json`으로 확립한 「격리 빌드 → 원자적 교체」와 같은 패턴을 쓴다.
 *   NEXT_DIST_DIR=.next.new npx next build     # 운영 .next 미접촉
 *   Move-Item .next .next.bak_<stamp>          # 롤백 지점
 *   Move-Item .next.new .next                  # 원자적 교체
 *   (그 뒤 :3002 재기동)
 *
 * 미지정이면 Next 기본값 `.next` — 개발(`next dev`)·기존 절차에 영향이 없다.
 * 상세: `docs/DEPLOY-DIST-SWAP.md`
 */
/**
 * ★ 동일 출처 API 프록시 (2026-09-08)
 *
 * 세션 쿠키는 **호스트 스코프**다(포트는 무시하지만 호스트명은 넘지 못한다).
 * `NEXT_PUBLIC_API_URL`이 절대 IP URL이면, 내부 DNS 도메인(`pop.everdigm.com`)으로
 * 접속했을 때 페이지 호스트와 API 호스트가 갈라져 **쿠키가 실리지 않고**
 * `PopSessionGuard`가 붙은 엔드포인트가 전부 401이 된다.
 * (실측 2026-09-08: 도메인 흐름 `/api/outsrc/virt-orders` → 401, IP 흐름 → 200)
 *
 * 그래서 브라우저는 **자기가 붙은 호스트(:3002)로만** 호출하게 하고, 여기서 백엔드로 넘긴다.
 * `NEXT_PUBLIC_API_URL=""`(동일 출처)와 짝이다. 도메인·IP·향후 HTTPS가 전부 자동으로 맞는다.
 *
 * `afterFiles` = 파일시스템 라우트 **뒤**에 평가 → 프론트 자체 `/api/auth/login|logout`이
 * 먼저 잡히고 나머지 `/api/*`만 백엔드로 간다. (경로 충돌 해소)
 *
 * ⚠ `BACKEND_ORIGIN`은 **서버 전용**이다(`NEXT_PUBLIC_` 접두어 금지 — 브라우저에 인라인되면
 *   127.0.0.1을 부르게 된다). 서버사이드 fetch(로그인 검증·svc 메뉴)도 이 값을 쓴다.
 */
const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN ?? 'http://127.0.0.1:3003';

const nextConfig: NextConfig = {
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  async rewrites() {
    return {
      afterFiles: [
        { source: '/api/:path*', destination: `${BACKEND_ORIGIN}/api/:path*` },
      ],
    };
  },
};

export default nextConfig;

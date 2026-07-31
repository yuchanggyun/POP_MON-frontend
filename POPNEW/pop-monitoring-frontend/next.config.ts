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
const nextConfig: NextConfig = {
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default nextConfig;

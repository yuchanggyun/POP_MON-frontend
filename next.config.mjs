/**
 * 이 파일이 생기기 전까지 이 앱은 next.config 없이 **전부 기본값**으로 돌았다.
 * 그 동작을 바꾸지 않는 것이 이 파일의 제1 원칙이다 — 아래 distDir 분기 하나만 추가한다.
 *
 * 왜 필요한가: 운영 대상 :3000 과 개발 대상 :3013(`npm run dev:71`)이 같은 디렉터리에서 돌면
 * 두 컴파일러가 같은 `.next` 를 동시에 쓴다. 실제로 그 충돌로 `main.js`/`pages/_app.js` 가 404가 되어
 * hydration 이 깨졌고 렌더 검증이 며칠 막혔다(docs/scm-web/probes/phase1_wrapup.md §1-2).
 *
 *   :3000  NEXT_DIST_DIR 미설정 → '.next'      (기존과 동일 — 무회귀)
 *   :3013  NEXT_DIST_DIR='.next-dev'           (scripts/dev-71.mjs 가 주입)
 */
/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
};

export default nextConfig;

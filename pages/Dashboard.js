// pages/dashboard.jsx

// [2026-07-28 21:5x KSYSTEM개발총괄아키텍트] 아래 import는 존재하지 않는 모듈을 가리켰다.
//   - `frontend/components/` 디렉터리 자체가 없고, `@/*` 경로 별칭도 jsconfig/tsconfig에 정의된 적이 없다.
//   - 즉 이 화면은 처음부터 동작한 적이 없는 스캐폴드다(파일 최종수정 2025-12-26).
//   - 그런데 next dev가 이 컴파일 오류를 전역 상태로 유지해 **:3000의 모든 라우트가 500**이 됐다
//     (21:43 총괄 실측: /, /mat-out, /bom-hub-delvin 포함 전 라우트 500).
//   - 실제 구현은 페이지 `pages/Productiondashboard.js`에 있다. 아래 import를 되살리려면
//     그 파일을 컴포넌트로 분리하고 `@/*` 별칭을 먼저 정의해야 한다.
// 원복 방법: 이 주석 블록과 placeholder를 지우고 아래 한 줄을 되살리면 된다(단, 전역 500도 함께 돌아온다).
// import ProductionDashboard from '@/components/ProductionDashboard';

/**
 * 생산 공정 모니터링 대시보드 페이지 (미구현 — placeholder)
 *
 * URL: http://localhost:3000/Dashboard
 */
export default function DashboardPage() {
    return (
        <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
            <h2>생산 공정 모니터링 대시보드 — 미구현</h2>
            <p>
                이 페이지는 완성되지 않은 스캐폴드입니다.
                동작하는 화면은 <a href="/Productiondashboard">/Productiondashboard</a> 입니다.
            </p>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────
// 고급 사용 예제
// ─────────────────────────────────────────────────────────────────

/**
 * 예제 1: 커스텀 API URL
 */
// export default function DashboardPage() {
//   return (
//     <ProductionDashboard
//       apiUrl="https://api.example.com/production-data"
//       factUnit={1}
//       autoLoad={true}
//     />
//   );
// }

/**
 * 예제 2: 수동 로드 (자동 로드 비활성화)
 */
// export default function DashboardPage() {
//   return (
//     <ProductionDashboard
//       apiUrl="/api/live-grid"
//       factUnit={2}
//       autoLoad={false}  // 사용자가 새로고침 버튼 클릭 시에만 로드
//     />
//   );
// }

/**
 * 예제 3: 서버사이드 데이터 프리로드
 */
// export async function getServerSideProps() {
//   try {
//     const res = await fetch('http://localhost:3000/api/live-grid?factUnit=2');
//     const result = await res.json();
//
//     return {
//       props: {
//         initialData: result.data || []
//       }
//     };
//   } catch (error) {
//     return {
//       props: {
//         initialData: [],
//         error: '데이터 로드 실패'
//       }
//     };
//   }
// }
//
// export default function DashboardPage({ initialData, error }) {
//   // initialData를 사용하는 커스텀 로직 추가 가능
//   return (
//     <ProductionDashboard
//       apiUrl="/api/live-grid"
//       factUnit={2}
//       autoLoad={false}
//     />
//   );
// }

/**
 * 예제 4: 레이아웃과 함께 사용
 */
// import Layout from '@/components/Layout';
// import ProductionDashboard from '@/components/ProductionDashboard';
//
// export default function DashboardPage() {
//   return (
//     <Layout>
//       <div className="container mx-auto">
//         <ProductionDashboard
//           apiUrl="/api/live-grid"
//           factUnit={2}
//           autoLoad={true}
//         />
//       </div>
//     </Layout>
//   );
// }

/**
 * 예제 5: 인증이 필요한 페이지
 */
// import { useSession } from 'next-auth/react';
// import { useRouter } from 'next/router';
// import { useEffect } from 'react';
// import ProductionDashboard from '@/components/ProductionDashboard';
//
// export default function DashboardPage() {
//   const { data: session, status } = useSession();
//   const router = useRouter();
//
//   useEffect(() => {
//     if (status === 'unauthenticated') {
//       router.push('/login');
//     }
//   }, [status, router]);
//
//   if (status === 'loading') {
//     return <div>로딩 중...</div>;
//   }
//
//   if (!session) {
//     return null;
//   }
//
//   return (
//     <ProductionDashboard
//       apiUrl="/api/live-grid"
//       factUnit={2}
//       autoLoad={true}
//     />
//   );
// }
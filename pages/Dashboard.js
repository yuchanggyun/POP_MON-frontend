// pages/dashboard.jsx

import ProductionDashboard from '@/components/ProductionDashboard';

/**
 * 생산 공정 모니터링 대시보드 페이지
 *
 * 기본 사용법:
 * - 자동으로 /api/live-grid를 호출하여 데이터 로드
 * - FactUnit 선택 및 실시간 새로고침 기능
 *
 * URL: http://localhost:3000/dashboard
 */
export default function DashboardPage() {
    return (
        <ProductionDashboard
            apiUrl="/api/ProgressInOut"
            factUnit={2}
            autoLoad={true}
        />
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
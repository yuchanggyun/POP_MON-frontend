import { notFound } from 'next/navigation';
import { OUTSRC_PAGES, outsrcPage } from '@/lib/auth/outsrcProfiles';
import OutsrcStepsClient from '../../_outsrc/OutsrcStepsClient';

/**
 * 기종별 붐 단수 마스터 — 업체 페이지 아래에 둔다.
 * 업체도 「이 기종은 몇 단까지 있는가」를 확인할 수 있어야 하고,
 * 슬러그 아래에 두면 세션·권한 경로가 실적입력·진행현황과 같아진다.
 */
export function generateStaticParams() {
  return OUTSRC_PAGES.filter((p) => p.family === 'boom').map((p) => ({ slug: p.slug }));
}

export const metadata = { title: 'CP 붐제관 기종별 단수 마스터' };

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const profile = outsrcPage(slug);
  if (!profile || profile.family === 'frame') notFound();
  return <OutsrcStepsClient profile={profile} />;
}

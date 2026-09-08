import { notFound } from 'next/navigation';
import { OUTSRC_PAGES, outsrcPage } from '@/lib/auth/outsrcProfiles';
import OutsrcStatusClient from '../../_outsrc/OutsrcStatusClient';
import { t } from '../../_outsrc/terms';

/**
 * 전체 공정진행현황 — 실적 입력과 **별도 URL**로 둔다.
 * 단말에서 모달은 뒤 화면 상태를 잃기 쉽고, 업체가 「현황만 보는 링크」를
 * 사무실 PC 에서 따로 열 수 있어야 하기 때문이다.
 */
export function generateStaticParams() {
  return OUTSRC_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const p = outsrcPage(slug);
  return {
    title: t(
      p
        ? `${p.vendorName} · ${p.family === 'frame' ? '프레임제관' : '붐제관'} 진행현황`
        : '붐제관 진행현황',
    ),
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const profile = outsrcPage(slug);
  if (!profile) notFound();
  return <OutsrcStatusClient profile={profile} />;
}

import { notFound } from 'next/navigation';
import { OUTSRC_PAGES, outsrcPage } from '@/lib/auth/outsrcProfiles';
import OutsrcClient from '../_outsrc/OutsrcClient';
import { t } from '../_outsrc/terms';

/**
 * 외주 실적 입력 페이지 — slug 하나가 「업체 × 구역」 하나다.
 *
 * 8개 페이지를 파일 8개로 두지 않고 동적 라우트 하나로 만든다. 화면 구성이 동일하고
 * 다른 것은 프로필(업체명·구역·공정명)뿐이며, 그 프로필은 서버 상수에서 온다.
 * 미등재 slug 는 404 다 — middleware 정규식이 이미 세션 발급을 막지만 이중으로 fail-closed.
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
  return { title: t(p ? `${p.vendorName} · ${p.procName} 실적 입력` : '외주 실적 입력') };
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const profile = outsrcPage(slug);
  if (!profile) notFound();
  return <OutsrcClient profile={profile} />;
}

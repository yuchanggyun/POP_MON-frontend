import Link from 'next/link';
import { OUTSRC_PAGES } from '@/lib/auth/outsrcProfiles';
import {
  BTN_BASE,
  BTN_PRIMARY_FILTER,
  CARD,
  CARD_ACCENT,
  CARD_HEADER,
  HINT,
  PAGE_BG,
  SECTION_BAR,
  SECTION_TITLE,
  TYPE,
} from '../work-entry/_line/lineTheme';
import { t } from './_outsrc/terms';

export const metadata = { title: t('CP 제관 외주 페이지(붐·프레임)') };

/**
 * 외주 페이지 목록 — 단말 최초 설정용.
 *
 * ★ 실적 입력·현황 화면과 **같은 디자인 정본**(`_line/lineTheme`)을 쓴다.
 *
 * 로그인 없이 열린다. 여기서 자기 업체 링크를 열면 그 구역 상태가 자동으로 준비된다.
 * 성현테크(제관·로봇용접)·가람테크(교정마킹·가공)는 자기 두 링크를 나란히 본다.
 */
export default function OutsourcingIndexPage() {
  const byVendor = new Map<string, typeof OUTSRC_PAGES>();
  for (const p of OUTSRC_PAGES) {
    const list = byVendor.get(p.vendorName) ?? [];
    byVendor.set(p.vendorName, [...list, p] as typeof OUTSRC_PAGES);
  }

  return (
    <div
      className="min-h-screen p-1.5"
      style={{ backgroundColor: PAGE_BG }}
    >
      <div className={`${CARD} ${CARD_ACCENT} mb-1.5`}>
        <div className={`${CARD_HEADER} flex flex-wrap items-center gap-3`}>
          <span className={SECTION_BAR} />
          <h1 className={SECTION_TITLE}>{t('CP 제관 외주 페이지(붐·프레임)')}</h1>
          <span className={HINT}>
            자기 구역 링크를 현장 단말에 띄워 두십시오 — 별도 로그인은 없습니다
          </span>
        </div>
      </div>

      <div className="grid gap-1.5 [grid-template-columns:repeat(auto-fill,minmax(340px,1fr))]">
        {[...byVendor.entries()].map(([vendorName, pages]) => (
          <section key={vendorName} className={CARD}>
            <div className={`${CARD_HEADER} flex items-center gap-2`}>
              <span className={SECTION_BAR} />
              <h2 className={SECTION_TITLE}>{vendorName}</h2>
              <span className={HINT}>담당 구역 {pages.length}곳</span>
            </div>

            <ul className="flex flex-col gap-2 p-2">
              {pages.map((p) => (
                <li
                  key={p.slug}
                  className="box-border rounded border border-[#78838f] bg-[#f8fafb] p-2"
                >
                  <div className="mb-2 flex items-baseline gap-2">
                    <span className={TYPE.T4}>{p.procName}</span>
                    <span className={HINT}>구역 {p.procLocSeq}</span>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/pop/outsourcing/${p.slug}`}
                      className={`${BTN_PRIMARY_FILTER} flex-[2] justify-center`}
                    >
                      {t('실적 입력')}
                    </Link>
                    <Link
                      href={`/pop/outsourcing/${p.slug}/status`}
                      className={`${BTN_BASE} ${TYPE.T4} h-10 flex-1`}
                    >
                      진행현황
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

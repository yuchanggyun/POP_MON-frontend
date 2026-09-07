import Link from 'next/link';
import { OUTSRC_PAGES } from '@/lib/auth/outsrcProfiles';

export const metadata = { title: 'CP 붐제관 외주 페이지' };

/**
 * 외주 페이지 목록 — 단말 최초 설정용.
 *
 * 로그인 없이 열린다. 여기서 자기 업체 링크를 열면 그 구역 세션이 자동 발급된다.
 * 성현테크(제관·로봇용접)·가람테크(교정마킹·가공)는 자기 두 링크를 나란히 본다.
 */
export default function OutsourcingIndexPage() {
  const byVendor = new Map<string, typeof OUTSRC_PAGES>();
  for (const p of OUTSRC_PAGES) {
    const list = byVendor.get(p.vendorName) ?? [];
    byVendor.set(p.vendorName, [...list, p] as typeof OUTSRC_PAGES);
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#eef1f5',
        padding: '28px 24px 48px',
        boxSizing: 'border-box',
      }}
    >
      <header style={{ maxWidth: 1080, margin: '0 auto 24px' }}>
        <h1
          style={{
            margin: 0,
            fontSize: 26,
            fontWeight: 800,
            color: '#16202c',
            letterSpacing: '-0.01em',
          }}
        >
          CP 붐제관 외주 페이지
        </h1>
        <p style={{ margin: '8px 0 0', fontSize: 15, color: '#5a6472', lineHeight: 1.6 }}>
          업체별 작업구역 링크입니다. 현장 단말에서 자기 구역 링크를 열어 두고 쓰십시오.
          <br />
          링크를 열면 그 구역 전용 상태가 자동으로 설정됩니다 — 별도 로그인은 없습니다.
        </p>
      </header>

      <div
        style={{
          maxWidth: 1080,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
          gap: 16,
        }}
      >
        {[...byVendor.entries()].map(([vendorName, pages]) => (
          <section
            key={vendorName}
            style={{
              background: '#ffffff',
              border: '1px solid #d3d9e0',
              borderRadius: 10,
              padding: '18px 18px 14px',
              boxShadow: '0 1px 3px rgba(16,24,40,0.06)',
            }}
          >
            <h2
              style={{
                margin: '0 0 4px',
                fontSize: 19,
                fontWeight: 800,
                color: '#16202c',
              }}
            >
              {vendorName}
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#7b8593' }}>
              담당 구역 {pages.length}곳
            </p>

            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
              {pages.map((p) => (
                <li
                  key={p.slug}
                  style={{
                    border: '1px solid #e2e7ed',
                    borderRadius: 8,
                    padding: '12px 14px',
                    background: '#fafbfc',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <span style={{ fontSize: 17, fontWeight: 700, color: '#1b2430' }}>
                      {p.procName}
                    </span>
                    <span style={{ fontSize: 12, color: '#8a94a2' }}>
                      구역 {p.procLocSeq}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Link
                      href={`/pop/outsourcing/${p.slug}`}
                      style={{
                        flex: 2,
                        display: 'block',
                        textAlign: 'center',
                        padding: '12px 10px',
                        borderRadius: 6,
                        background: '#1f5fa8',
                        color: '#ffffff',
                        fontSize: 15,
                        fontWeight: 700,
                        textDecoration: 'none',
                      }}
                    >
                      실적 입력
                    </Link>
                    <Link
                      href={`/pop/outsourcing/${p.slug}/status`}
                      style={{
                        flex: 1,
                        display: 'block',
                        textAlign: 'center',
                        padding: '12px 10px',
                        borderRadius: 6,
                        background: '#ffffff',
                        border: '1px solid #b9c2cc',
                        color: '#2c3742',
                        fontSize: 15,
                        fontWeight: 700,
                        textDecoration: 'none',
                      }}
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
    </main>
  );
}

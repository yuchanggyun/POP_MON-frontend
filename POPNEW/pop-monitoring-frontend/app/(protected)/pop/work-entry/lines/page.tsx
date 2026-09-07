// app/(protected)/pop/work-entry/lines/page.tsx
// 라인 전용 페이지 목록 — 현장 단말 초기 설정용. 로그인 없이 열린다(middleware: lib/auth/access.ts).
// 디자인 정본: docs/design-system/mockups/R3-Lines.dc.html (KSDS §8 적용 1호 사례).
// 색·타이포는 ../_line/lineTheme 토큰만 쓴다 — 이 파일에 hex 리터럴을 두지 않는다(KSDS §7 G1).
import { LINE_ORDER, LINE_PROFILES } from "../_lib/lineProfiles";
import {
  CARD,
  CARD_HEADER,
  HINT,
  LINE_CARD,
  LINE_CODE,
  LINE_FACT,
  LINE_GO,
  LINE_NAME,
  LINE_PATH,
  PAGE,
  PAGE_TITLE_BAR,
  SECTION_BAR,
  SECTION_TITLE,
  TYPE,
} from "../_line/lineTheme";

export const metadata = {
  title: "POP 공정실적등록 라인 목록 | POP Monitoring",
};

/** 로그인 없음 힌트 — 사람 아이콘에 사선 */
function NoLoginIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0M3 3l18 18" />
    </svg>
  );
}

/** 사업장 배지 앞 자물쇠 — 라인에 고정된다는 표시 */
function LockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="10" height="7" rx="1" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

function GoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

export default function Page() {
  return (
    <main className={`${PAGE} flex min-h-screen flex-col gap-3 p-3`}>
      {/* 타이틀 — 카드 상단 2px CI 액센트(역할①). 목업의 border-left 는 폐기됐다 */}
      <div className={PAGE_TITLE_BAR}>
        <h1 className={`${TYPE.T5} m-0 whitespace-nowrap`}>POP 공정실적등록 · 라인 선택</h1>
        <span className={`${HINT} ml-auto inline-flex items-center gap-1`}>
          <NoLoginIcon />
          현장 단말 · 로그인 없음
        </span>
      </div>

      <section className={`${CARD} min-h-0 flex-1`}>
        <header className={CARD_HEADER}>
          <h2 className={SECTION_TITLE}>
            <span className={SECTION_BAR} />
            라인
          </h2>
          <span className={`${HINT} ml-auto`}>
            단말이 담당하는 라인을 선택하면 사업장이 그 라인으로 고정됩니다
          </span>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-auto p-3 sm:grid-cols-2">
          {LINE_ORDER.map((k) => {
            const p = LINE_PROFILES[k];
            return (
              <a key={k} href={p.path} className={LINE_CARD}>
                <span className={LINE_CODE}>{p.code}</span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className={LINE_NAME}>{p.shortName}</span>
                  <span className={LINE_PATH}>{p.path}</span>
                </span>
                <span className={LINE_FACT}>
                  <LockIcon />
                  {p.label}
                </span>
                <span className={LINE_GO}>
                  <GoIcon />
                </span>
              </a>
            );
          })}
        </div>
      </section>
    </main>
  );
}

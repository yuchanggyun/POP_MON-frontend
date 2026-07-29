import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "생산모듈(PD) 조회" };

/**
 * PD 웹 전환 화면 색인.
 *
 * `/api/pd/*` 백엔드가 담당하는 것은 **제뉴인 원본 화면**이다.
 * `/pop/*`(EVDM 변형 POP 화면)과 이름이 비슷해도 PgmSeq·테이블·SP가 전부 다른 별개 프로그램이다.
 */
const GROUPS: { title: string; items: { path: string; label: string; pgmSeq: number }[] }[] = [
  {
    title: "기초정보",
    items: [
      { path: "/pd/base/process", label: "공정명등록 (조회)", pgmSeq: 3590 },
      { path: "/pd/base/proc-type", label: "공정흐름유형등록 (조회)", pgmSeq: 145 },
      { path: "/pd/base/proc-type-evdm", label: "공정흐름유형등록_evdm (조회)", pgmSeq: 2002658 },
    ],
  },
  {
    title: "BOM",
    items: [
      { path: "/pd/bom/list", label: "BOM조회", pgmSeq: 3281 },
      { path: "/pd/bom/revers", label: "BOM역전개조회", pgmSeq: 963 },
      { path: "/pd/bom/summarized", label: "Summarized BOM조회", pgmSeq: 964 },
      { path: "/pd/bom/summarized-evdm", label: "Summarized BOM조회_evdm", pgmSeq: 2002937 },
      { path: "/pd/bom/plan-order-qty", label: "생산계획별 발주량산정 BOM조회", pgmSeq: 2003227 },
      { path: "/pd/bom/authority", label: "BOM 권한 조회", pgmSeq: 4959 },
    ],
  },
  {
    title: "라우팅(ROU)",
    items: [
      { path: "/pd/rou/item-proc-type", label: "품목별공정흐름유형등록 (조회)", pgmSeq: 969 },
      { path: "/pd/rou/item-proc-mat", label: "제품별공정별소요자재조회", pgmSeq: 5402 },
      { path: "/pd/rou/item-proc-wc", label: "제품별공정별워크센터조회", pgmSeq: 5403 },
      { path: "/pd/rou/fact-unit-item", label: "생산사업장별생산품목등록 (조회)", pgmSeq: 970 },
      { path: "/pd/rou/wc-single", label: "제품별공정별워크센터(간편)", pgmSeq: 6611 },
    ],
  },
];

export default function Page() {
  return (
    <div className="flex h-full flex-col gap-4 p-6">
      <h1 className="text-xl font-bold">생산모듈(PD) 조회</h1>
      <p className="text-sm text-zinc-600">
        제뉴인 원본 화면의 웹 전환분입니다. 전 화면 <strong>조회 전용</strong>이며 쓰기 경로는 차단돼 있습니다.
      </p>
      {/* 중복 구현 정리 기록 — 왜 여기 없는지 모르면 다시 만들게 된다 */}
      <p className="text-xs text-zinc-500">
        「Summarized 설계BOM조회(2003393)」는 이 목록에 없습니다 — 정본은 ERP 웹의{" "}
        <code>/ebom-summary</code>입니다(자매 화면 2003548과 코드 공유 + 사업부문 매핑 검증 보유).
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {GROUPS.map((g) => (
          <section key={g.title} className="rounded border border-zinc-200 bg-white p-3">
            <h2 className="mb-2 text-sm font-semibold text-zinc-700">{g.title}</h2>
            <ul className="flex flex-col gap-1">
              {g.items.map((it) => (
                <li key={it.path}>
                  <Link href={it.path} className="text-sm text-blue-700 hover:underline">
                    {it.label}
                  </Link>
                  <span className="ml-1 text-xs text-zinc-400">#{it.pgmSeq}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

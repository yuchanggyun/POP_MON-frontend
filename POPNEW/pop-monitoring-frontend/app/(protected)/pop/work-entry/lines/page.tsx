// app/(protected)/pop/work-entry/lines/page.tsx
// 라인 전용 페이지 목록 — 현장 단말 초기 설정용. 로그인 없이 열린다(middleware: lib/auth/access.ts).
import { LINE_ORDER, LINE_PROFILES } from "../_lib/lineProfiles";

export const metadata = {
  title: "POP 공정실적등록 라인 목록 | POP Monitoring",
};

export default function Page() {
  return (
    <main
      className="min-h-screen bg-[#e6e9ee] p-6"
      style={{ fontFamily: "'돋움', Dotum, '굴림', Gulim, 'Malgun Gothic', sans-serif" }}
    >
      <div className="mx-auto max-w-[720px] border border-[#b6bcc4] bg-white">
        <div className="border border-[#b6bcc4] bg-[#2e4a6b] px-3 py-1.5">
          <h1 className="text-[15px] font-bold text-white">POP 공정실적등록 · 라인 전용 페이지</h1>
        </div>
        <p className="px-4 pt-3 text-[13px] text-[#333c48]">
          현장 단말은 아래 라인 주소를 바로 열어 사용합니다. 로그인 없이 열리며, 사업장과 작업자가 라인에 맞게 고정됩니다.
        </p>
        <ul className="flex flex-col gap-2 p-4">
          {LINE_ORDER.map((k) => {
            const p = LINE_PROFILES[k];
            return (
              <li key={k}>
                <a
                  href={p.path}
                  className="flex h-[56px] items-center justify-between border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 text-[15px] font-bold text-[#1b2430] hover:from-[#f2f6fb] hover:to-[#cfd6de]"
                >
                  <span>{p.title}</span>
                  <span className="text-[12px] font-normal text-[#5b6470]">{p.path}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}

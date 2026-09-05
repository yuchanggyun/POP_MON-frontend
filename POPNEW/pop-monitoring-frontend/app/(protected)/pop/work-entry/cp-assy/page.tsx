// app/(protected)/pop/work-entry/cp-assy/page.tsx
// 라인 전용 페이지 — 사업장 고정(CPT=2), 작업자 = CP생산팀. 내부 처리·데이터는 ../Client와 동일한
// 훅/API를 공유하되, 화면 표현은 목업(R3-Line.dc.html) 기반 ../_line/LineClient 를 쓴다.
// 스펙: docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md §2
import LineClient from "../_line/LineClient";
import { LineProvider } from "../_lib/line";
import { LINE_PROFILES } from "../_lib/lineProfiles";

const PROFILE = LINE_PROFILES["cp-assy"];

export const metadata = {
  title: `${PROFILE.title} | POP Monitoring`,
};

export default function Page() {
  return (
    <LineProvider profile={PROFILE}>
      <LineClient />
    </LineProvider>
  );
}

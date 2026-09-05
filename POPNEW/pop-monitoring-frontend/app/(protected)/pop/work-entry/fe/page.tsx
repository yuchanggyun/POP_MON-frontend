// app/(protected)/pop/work-entry/fe/page.tsx
// 라인 전용 페이지 — 사업장 고정(특장=3), 작업자 = FE생산팀+FE제관팀. 내부 처리는 ../Client 공유.
// 스펙: docs/superpowers/specs/2026-09-05-pop-work-entry-line-pages-design.md §2
import PopWorkEntryClient from "../Client";
import { LineProvider } from "../_lib/line";
import { LINE_PROFILES } from "../_lib/lineProfiles";

const PROFILE = LINE_PROFILES.fe;

export const metadata = {
  title: `${PROFILE.title} | POP Monitoring`,
};

export default function Page() {
  return (
    <LineProvider profile={PROFILE}>
      <PopWorkEntryClient />
    </LineProvider>
  );
}

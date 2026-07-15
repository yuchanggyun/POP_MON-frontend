// app/(protected)/monit/hed/wip/_components/LayoutBoard.tsx — 레이아웃 그리드 렌더
import type { WipLayout } from "../_config/types";
import type { SlotView } from "../_lib/layout";
import ProcSlot from "./ProcSlot";

export default function LayoutBoard({
  layout,
  slots,
  unitLabel,
}: {
  layout: WipLayout;
  slots: SlotView[];
  unitLabel: string;
}) {
  // ⚠️ 칸내 스크롤(ProcSlot)은 그리드 행 높이가 '유한'해야 동작한다.
  // 컨테이너 높이가 auto면 1fr 행이 내용만큼 늘어나 26장 카드가 레이아웃을 밀어낸다.
  // → 컨테이너에 뷰포트 기반 확정 높이를 주고 행은 minmax(0,1fr)로 나눠 갖게 한다
  //   (행 스팬 비율 유지 = 스펙 §4 "레이아웃 비율 유지"). 화면이 짧으면 min-h로 하한.
  return (
    <div
      className="grid h-[calc(100vh-230px)] min-h-[480px] gap-2"
      style={{
        gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
      }}
    >
      {slots.map((v) => (
        <ProcSlot key={v.slot.key} view={v} unitLabel={unitLabel} />
      ))}
    </div>
  );
}

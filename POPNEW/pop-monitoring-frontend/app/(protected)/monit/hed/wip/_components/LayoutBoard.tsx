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
  // → 부모(BuWipClient)가 flex h-screen 컬럼이고 이 보드가 min-h-0 flex-1로 남은 공간을
  //   전부 흡수하므로, 행은 minmax(0,1fr)로 그 확정 높이를 나눠 갖는다
  //   (행 스팬 비율 유지 = 스펙 §4 "레이아웃 비율 유지").
  return (
    <div
      className="grid min-h-0 flex-1 gap-2"
      style={{
        gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
      }}
    >
      {slots.map((v) => (
        <ProcSlot key={v.slot.key} view={v} cols={layout.cols} unitLabel={unitLabel} />
      ))}
    </div>
  );
}

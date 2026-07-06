// app/(protected)/monit/fe/jegwan/_components/ZoneSection.tsx

import type { JegwanCard, JegwanZoneDef } from "../_lib/types";
import JegwanCell from "./JegwanCell";

export default function ZoneSection({
  zone,
  cards,
  skeleton,
}: {
  zone: JegwanZoneDef;
  cards: JegwanCard[];
  skeleton?: boolean;
}) {
  const hasCards = cards.length > 0;

  // 구역 라벨 존 (제관 지그 작업 / 출하대기장소) — 실적 카드 없음
  if (zone.labelOnly && !hasCards) {
    return (
      <section
        className="flex min-h-[190px] min-w-0 items-center justify-center rounded-md border-[1.5px] border-[#C7D3E8] bg-[#16213A] p-2.5"
        style={{ gridArea: zone.area }}
      >
        <span className="text-[clamp(22px,2vw,34px)] font-extrabold tracking-[2px] text-[#D7E1F2]">
          {zone.name}
        </span>
      </section>
    );
  }

  return (
    <section
      className="flex min-h-[190px] min-w-0 flex-col rounded-md border-[1.5px] border-[#C7D3E8] bg-[#16213A] p-2.5"
      style={{ gridArea: zone.area }}
    >
      <div className="mb-2.5 min-w-[55%] self-center rounded-lg border border-[#56617A] bg-[#3A4356] px-4 py-2 text-center text-[clamp(15px,1.2vw,20px)] font-extrabold whitespace-nowrap text-white">
        {zone.name}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 overflow-y-auto">
        {cards.map((card) => (
          <JegwanCell key={card.workSeq} card={card} />
        ))}
        {skeleton && !hasCards && (
          <div className="h-16 animate-pulse rounded-md bg-[#1B2740]" />
        )}
      </div>
    </section>
  );
}

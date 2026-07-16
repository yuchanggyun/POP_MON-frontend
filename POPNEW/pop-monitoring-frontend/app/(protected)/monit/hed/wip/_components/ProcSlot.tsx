// app/(protected)/monit/hed/wip/_components/ProcSlot.tsx — 레이아웃 한 칸(헤더 + 스크롤 본문)
import type { SlotView } from "../_lib/layout";
import UnitChip from "./UnitChip";

/** gridArea "rowStart / colStart / rowEnd / colEnd"에서 열 스팬(colEnd - colStart)을 구한다.
 *  기하(gridArea)는 손대지 않고, 파생값으로 칩 그리드 열 수만 정한다. 파싱 실패 시 1열로 안전 폴백. */
function colSpanOf(gridArea: string): number {
  const parts = gridArea.split("/").map((p) => p.trim());
  if (parts.length !== 4) return 1;
  const [, colStart, , colEnd] = parts.map(Number);
  if (!Number.isFinite(colStart) || !Number.isFinite(colEnd)) return 1;
  return colEnd - colStart;
}

// 이식 출처: app/(protected)/monit/cp/_components/GridCell.tsx accentTextColor() ACCENT_TEXT
// text-white 헤더 배경 대비가 WCAG AA(4.5:1) 미달인 accent를 손으로 다크닝한 트윈으로 교체.
// 맵에 없는 accent는 원래 값 그대로 사용(폴백).
const ACCENT_HEADER_BG: Record<string, string> = {
  "#805AD5": "#7150BC", // main (메인조립)
  "#2B6CB0": "#2866A5", // chassis (샤시탑재)
  "#D97706": "#9F5706", // chassis-mod (샤시개조) / AT 사상장
  "#059669": "#057652", // accessory (액세서리)
  "#2F855A": "#297650", // core-pump (코어펌프) / AT 파워셀조립
  "#3A7CA5": "#346E92", // drive-unit (드라이브 유닛)
  "#4C6FFF": "#3F5CD4", // leg (레그조립)
  "#6B7280": "#5F6571", // etc (기타공정) / FE·AT 비가동
  "#B7791F": "#8F5F18", // test (시험)
  "#C53030": "#B92D2D", // final-check (완성검사)
  "#DC2626": "#C32222", // confirm-check (확인검사)
  "#94A3B8": "#5A6370", // status/waiting 오버라이드
};

function headerBgOf(accent: string): string {
  return ACCENT_HEADER_BG[accent.toUpperCase()] ?? accent;
}

export default function ProcSlot({
  view,
  unitLabel,
  cols,
}: {
  view: SlotView;
  unitLabel: string;
  cols: number;
}) {
  const { slot, units } = view;
  const colSpan = colSpanOf(slot.gridArea);
  // 2열은 '밀도가 필요한 넓은 칸'에서만. 폭만으로 판단하면 성긴 칸(아웃트리거 3대·세척장 3로트)도
  // 2열이 되어 기종/호기(AT는 로트번호)가 잘린다 — 밀도 이득 없이 가독성만 손실.
  // 판단: 카드 수 ≥ DENSE(스크롤에 가려질 만큼 많음) AND 보드 폭비율 ≥ MIN(2열 나눠도 안 좁음).
  // 밀집 칸은 2열+툴팁으로 밀도 우선(액세서리 26·AT 브라켓 32), 성긴 칸은 1열 전체표시.
  const DENSE = 8;
  const MIN_WIDTH_FRAC = 0.19;
  const widthFrac = cols > 0 ? colSpan / cols : 0;
  const wide = units.length >= DENSE && widthFrac >= MIN_WIDTH_FRAC;
  return (
    <div
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-line"
      style={{ gridArea: slot.gridArea, background: `${slot.tint}99` }}
    >
      <div
        className="flex shrink-0 items-center justify-between gap-1 px-2 py-1 text-[11px] font-bold text-white"
        style={{ background: headerBgOf(slot.accent) }}
      >
        <span className="min-w-0 truncate" title={slot.title}>{slot.title}</span>
        <span className="shrink-0 rounded bg-white/25 px-1.5">
          {units.length > 0 ? `${units.length} ${unitLabel}` : "-"}
        </span>
      </div>
      <div
        className={`grid min-h-0 flex-1 auto-rows-min content-start gap-1 overflow-y-auto p-1 ${wide ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {units.map((u) => (
          <UnitChip key={u.prodPlanSeq} unit={u} />
        ))}
      </div>
    </div>
  );
}

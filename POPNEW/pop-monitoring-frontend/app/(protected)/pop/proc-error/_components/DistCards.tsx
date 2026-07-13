// app/(protected)/pop/proc-error/_components/DistCards.tsx
// 분포 카드 4종 — 유형별 / 월별 추이 / 경과일수 / 부서별 미결 Top. CSS 바 (차트 라이브러리 없음).

"use client";

import type { Dashboard } from "../_lib/api";
import {
  CARD_CLS,
  CARD_HD_CLS,
  CARD_SUB_CLS,
  CARD_TITLE_CLS,
  stopTypeColor,
} from "../_lib/ui";

const ROW_CLS = "flex items-center gap-2 px-3.5 py-1";
const NAME_CLS = "w-[96px] shrink-0 truncate text-[11.5px] font-semibold text-[#44546b]";
const CNT_CLS = "w-[34px] shrink-0 text-right text-[11.5px] font-extrabold text-[#26324a]";

function HBar({ pct, color }: { pct: number; color: string }) {
  return (
    <span className="h-[8px] flex-1 overflow-hidden rounded-full bg-[#f0f3f7]">
      <span
        className="block h-full rounded-full"
        style={{ width: `${Math.max(pct, 2)}%`, background: color }}
      />
    </span>
  );
}

function Card({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${CARD_CLS} flex min-w-0 flex-1 flex-col`}>
      <div className={CARD_HD_CLS}>
        <h2 className={CARD_TITLE_CLS}>{title}</h2>
        {sub ? <span className={CARD_SUB_CLS}>{sub}</span> : null}
      </div>
      <div className="flex flex-1 flex-col justify-center py-1.5">{children}</div>
    </section>
  );
}

const AGING_COLORS: Record<string, string> = {
  "0-29d": "#8a94a6",
  "30-89d": "#d3a410",
  "90-179d": "#c96a10",
  "180d+": "#c0392b",
};

export function DistCards({ data }: { data: Dashboard }) {
  const typeMax = Math.max(1, ...data.byStopType.map((s) => s.cnt));
  const monthMax = Math.max(1, ...data.monthly.map((m) => m.cnt));
  const agingMax = Math.max(1, ...data.aging.map((a) => a.cnt));
  const deptTop = data.byDept.slice(0, 8);
  const deptMax = Math.max(1, ...deptTop.map((d) => d.openCnt));

  return (
    <div className="grid shrink-0 grid-cols-2 gap-2.5 xl:grid-cols-4">
      <Card title="유형별 분포" sub={`${data.summary.total}건`}>
        {data.byStopType.map((s) => (
          <div key={s.stopType} className={ROW_CLS}>
            <span className={NAME_CLS}>{s.name}</span>
            <HBar pct={(s.cnt / typeMax) * 100} color={stopTypeColor(s.stopType)} />
            <span className={CNT_CLS}>{s.cnt}</span>
          </div>
        ))}
      </Card>

      <Card title="월별 발생 추이" sub={`${data.monthly.length}개월`}>
        <div className="flex h-[86px] items-end gap-1.5 px-3.5 pb-1">
          {data.monthly.map((m) => (
            <div key={m.ym} className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
              <span className="text-[10px] font-extrabold text-[#26324a]">{m.cnt}</span>
              <span
                className="w-full rounded-t bg-gradient-to-b from-[#3b82f6] to-[#2a63d6]"
                style={{ height: `${Math.max((m.cnt / monthMax) * 56, 3)}px` }}
              />
              <span className="truncate text-[9.5px] text-[#98a3b3]">{m.ym.slice(2)}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="경과일수 (미결)" sub={`최장 ${data.summary.maxAgingDays ?? "-"}일`}>
        {data.aging.map((a) => (
          <div key={a.bucket} className={ROW_CLS}>
            <span className={NAME_CLS}>{a.bucket}</span>
            <HBar pct={(a.cnt / agingMax) * 100} color={AGING_COLORS[a.bucket] ?? "#8a94a6"} />
            <span className={CNT_CLS}>{a.cnt}</span>
          </div>
        ))}
      </Card>

      <Card title="부서별 미결 Top" sub={`${data.byDept.length}개 부서`}>
        {deptTop.map((d) => (
          <div key={d.deptSeq} className={ROW_CLS}>
            <span className={NAME_CLS}>{d.deptName || `부서 ${d.deptSeq}`}</span>
            <HBar pct={(d.openCnt / deptMax) * 100} color="#c0392b" />
            <span className={CNT_CLS}>{d.openCnt}</span>
          </div>
        ))}
        {deptTop.length === 0 ? (
          <p className="px-3.5 py-2 text-[11.5px] text-[#98a3b3]">관련부서 기록 없음</p>
        ) : null}
      </Card>
    </div>
  );
}

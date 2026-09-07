"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { OutsrcPageProfile } from "@/lib/auth/outsrcProfiles";
import {
  BTN_BASE,
  CARD,
  CARD_ACCENT,
  CARD_HEADER,
  CHIP_BASE,
  EMPTY_TEXT,
  HINT,
  LOAD_ERROR,
  PAGE_BG,
  SECTION_BAR,
  SECTION_TITLE,
  TD_BASE,
  TH,
  TYPE,
  chipStyle,
} from "../../work-entry/_line/lineTheme";
import { outsrcApiFor } from "./outsrcApi";
import type { ModelStepRow } from "./types";

/**
 * 기종별 **붐 단수 마스터** — 읽기 전용.
 *
 * ★ 왜 필요한가: CP 붐제관 템플릿(TS75)은 기종을 가리지 않고 **6단 전부**를 전개한다.
 *   4단짜리 호기에도 5·6단 공정이 만들어지므로, 화면이 계획을 그대로 보여 주면
 *   있지도 않은 단이 뜨고 진행률 분모도 부풀려져 **다 끝내도 100% 가 되지 않는다.**
 *   이 표가 「그 기종이 실제로 몇 단인가」를 정하고, 실적입력·진행현황이 그것을 따른다.
 *
 * ★ 지금 값은 **관측**이다 — 운영 실적에서 기종별로 관측된 최대 단이다.
 *   근거가 얇은 기종(실적 10행 미만)은 채택하지 않고 기본 6단으로 둔다.
 *   없는 단을 감추는 것보다 남는 단을 보여 주는 쪽이 안전하기 때문이다.
 *   최종 확정은 현업 몫이며, 편집은 마스터 테이블 승인 후에 연다.
 */

const TD_C = `h-9 ${TD_BASE} text-center text-[13px]`;
const TD_L = `h-9 ${TD_BASE} text-left text-[13px]`;

/** 단수 칩 색 — 단수가 클수록 진하게 */
const STEP_BG: Record<number, string> = {
  3: "#E8EEF5",
  4: "#DDEBD3",
  5: "#BDD7EE",
  6: "#9DC3E6",
};

export default function OutsrcStepsClient({
  profile,
}: {
  profile: OutsrcPageProfile;
}) {
  const [rows, setRows] = useState<ModelStepRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const api = outsrcApiFor(profile.slug);
    setLoading(true);
    api
      .modelSteps()
      .then((r) => {
        if (!cancelled) {
          setRows(r);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "단수 마스터를 읽지 못했습니다.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile.slug]);

  const adopted = rows.filter((r) => r.IsAdopted === 1);
  const pending = rows.filter((r) => r.IsAdopted !== 1);
  const byStep = new Map<number, number>();
  for (const r of adopted) byStep.set(r.Steps, (byStep.get(r.Steps) ?? 0) + 1);

  return (
    <div
      className="flex h-screen flex-col gap-1.5 overflow-hidden p-1.5"
      style={{ backgroundColor: PAGE_BG }}
    >
      <div className={`${CARD} ${CARD_ACCENT} shrink-0`}>
        <div className={`${CARD_HEADER} flex flex-wrap items-center gap-3`}>
          <span className={SECTION_BAR} />
          <h1 className={SECTION_TITLE}>CP 붐제관 기종별 단수 마스터</h1>
          <span className={HINT}>
            읽기 전용 · 화면에 보이는 단은 여기 값까지다 · 편집은 마스터 승인 후
          </span>
          <Link
            href={`/pop/outsourcing/${profile.slug}`}
            className={`${BTN_BASE} ${TYPE.T4} ml-auto h-9 px-3`}
          >
            실적 입력으로
          </Link>
          <Link
            href={`/pop/outsourcing/${profile.slug}/status`}
            className={`${BTN_BASE} ${TYPE.T4} h-9 px-3`}
          >
            진행현황
          </Link>
        </div>
      </div>

      <div className={`${CARD} shrink-0`}>
        <div className="flex flex-wrap items-center gap-2 px-2 py-1.5">
          {[...byStep.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([step, n]) => (
              <span
                key={step}
                className={CHIP_BASE}
                style={chipStyle(STEP_BG[step] ?? "#D9D9D9")}
              >
                {step}단 {n}종
              </span>
            ))}
          {pending.length > 0 && (
            <span className={CHIP_BASE} style={chipStyle("#FECC4B")}>
              미확정 {pending.length}종
            </span>
          )}
          <span className={HINT}>
            미확정 = 실적 근거가 얇아 관측을 채택하지 않은 기종. 기본 6단으로 보인다
          </span>
        </div>
      </div>

      <div className={`${CARD} min-h-0 flex-1 overflow-auto`}>
        {error && (
          <div className="px-2 py-1.5 text-[13px]" style={{ color: LOAD_ERROR }}>
            {error}
          </div>
        )}
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={TH} style={{ width: 220 }}>
                기종
              </th>
              <th className={TH} style={{ width: 90 }}>
                단수
              </th>
              <th className={TH} style={{ width: 90 }}>
                확정
              </th>
              <th className={TH} style={{ width: 110 }}>
                관측 최대 단
              </th>
              <th className={TH} style={{ width: 90 }}>
                실적 행
              </th>
              <th className={TH} style={{ width: 90 }}>
                지시
              </th>
              <th className={TH}>근거</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td className={TD_C} colSpan={7} style={{ color: EMPTY_TEXT }}>
                  불러오는 중…
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td className={TD_C} colSpan={7} style={{ color: EMPTY_TEXT }}>
                  기종 없음
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.ModelSeq}>
                <td className={`${TD_L} font-bold`}>{r.ModelName}</td>
                <td className={TD_C}>
                  <span
                    className={CHIP_BASE}
                    style={chipStyle(STEP_BG[r.Steps] ?? "#D9D9D9")}
                  >
                    {r.Steps}단
                  </span>
                </td>
                <td className={TD_C}>
                  {r.IsAdopted === 1 ? (
                    "확정"
                  ) : (
                    <span className={CHIP_BASE} style={chipStyle("#FECC4B")}>
                      미확정
                    </span>
                  )}
                </td>
                <td className={TD_C}>
                  {r.ObservedMaxStep > 0 ? `${r.ObservedMaxStep}단` : "—"}
                </td>
                <td className={TD_C}>{r.WorkRows}</td>
                <td className={TD_C}>{r.Orders}</td>
                <td className={`${TD_L}`} style={{ color: EMPTY_TEXT }}>
                  {r.IsAdopted === 1
                    ? `실적 ${r.WorkRows}행에서 ${r.ObservedMaxStep}단까지 관측`
                    : `실적 ${r.WorkRows}행 — 근거가 얇아 기본 ${r.DefaultSteps}단 적용`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

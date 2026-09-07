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
import { t } from "./terms";
import type { ModelStepRow } from "./types";

/**
 * 기종별 붐 단수 **분포** — 읽기 전용.
 *
 * ★ 정본은 **계획**이다. 2026-09-07 템플릿 재구축부터 계획 전개가 호기별 단수만큼만
 *   깔린다(전개 공정수 = 단수 × 7구역 + 검사 2, 실측 363건 전수 일치). 그래서 화면은
 *   따로 마스터를 두지 않고 계획을 읽는다 — 두 벌을 두면 반드시 어긋난다.
 *
 * ★ **단수는 기종 속성이 아니다.** 같은 기종이라도 호기마다 다르다(실측 35종 중 16종).
 *   그래서 하나로 뭉치지 않고 최소~최대로 보여 준다 — 「이 기종은 5단」이라고 쓰면
 *   1단짜리 호기가 있는 기종에서 거짓이 된다.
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

  const uniform = rows.filter((r) => r.IsUniform === 1);
  const mixed = rows.filter((r) => r.IsUniform !== 1);
  const byStep = new Map<number, number>();
  for (const r of uniform) byStep.set(r.MinStep, (byStep.get(r.MinStep) ?? 0) + 1);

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
            읽기 전용 · 정본은 계획이다 · 같은 기종도 호기마다 단수가 다를 수 있다
          </span>
          <Link
            href={`/pop/outsourcing/${profile.slug}`}
            className={`${BTN_BASE} ${TYPE.T4} ml-auto h-9 px-3`}
          >
            {t("실적 입력으로")}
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
          {mixed.length > 0 && (
            <span className={CHIP_BASE} style={chipStyle("#FECC4B")}>
              호기별 상이 {mixed.length}종
            </span>
          )}
          <span className={HINT}>
            호기별 상이 = 같은 기종인데 호기마다 단수가 다르다. 계획이 호기별로 정한다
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
              <th className={TH} style={{ width: 120 }}>
                단수
              </th>
              <th className={TH} style={{ width: 90 }}>
                호기 수
              </th>
              <th className={TH}>비고</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td className={TD_C} colSpan={5} style={{ color: EMPTY_TEXT }}>
                  불러오는 중…
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td className={TD_C} colSpan={5} style={{ color: EMPTY_TEXT }}>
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
                    style={chipStyle(STEP_BG[r.MaxStep] ?? "#D9D9D9")}
                  >
                    {r.IsUniform === 1 ? `${r.MinStep}단` : `${r.MinStep}~${r.MaxStep}단`}
                  </span>
                </td>
                <td className={TD_C}>{r.Units}</td>
                <td className={TD_L} style={{ color: EMPTY_TEXT }}>
                  {r.IsUniform === 1
                    ? `호기 ${r.Units}대 모두 ${r.MinStep}단`
                    : `호기마다 다름 — ${r.MinStep}단부터 ${r.MaxStep}단까지`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

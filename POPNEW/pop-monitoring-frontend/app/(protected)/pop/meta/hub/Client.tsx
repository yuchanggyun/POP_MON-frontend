"use client";
// app/(protected)/pop/meta/hub/Client.tsx
// POP 공정 메타 워크벤치 허브 — §3.1 5단계(로케이션→공정→공정흐름→매핑→템플릿) 체인 조회 전용 대시보드.
// 6단계 카드(§3.1 등록순서 문구 그대로) + R1/R2 위반 목록 + usage 상위 10 테이블 + 각 화면 딥링크.
// 쓰기 없음 — GET /api/pop/meta/hub/summary(Task 3) 단일 호출.
// UI: "Steelworks Console" 디자인 시스템(_meta-crud/meta-theme.css) 정렬 — 시각 전용, 로직 무변경.

import { useEffect, useState } from "react";
import Link from "next/link";
import "../../_meta-crud/meta-theme.css";
import { MetaPanel, MetaPageHeader } from "../../_meta-crud/MetaPanel";
import { getObject } from "../../_meta-crud/api";
import { hubSummarySchema, type HubSummary } from "./_lib/api";
import { ruleBadgeCls, statusBadge, STEP_DEFS, topUsageByPlanCount } from "./behaviors";

const USAGE_TOP_N = 10;

export default function Client() {
  const [summary, setSummary] = useState<HubSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getObject("/api/pop/meta/hub/summary", hubSummarySchema);
      setSummary(data);
    } catch (e) {
      setError(`허브 요약 조회 실패: ${(e as Error).message}`);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const usageTop = summary ? topUsageByPlanCount(summary.usage, USAGE_TOP_N) : [];

  return (
    <main className="mx-auto flex max-w-[1400px] flex-col gap-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <MetaPageHeader
          title="POP 공정 메타 워크벤치"
          subtitle="공정로케이션→공정명→공정흐름유형→매핑→템플릿→템플릿계획 등록 체인 현황(조회 전용)"
        />
        <div className="flex gap-2">
          <Link href="/pop/meta/template-studio" className="pmx-btn">
            템플릿 스튜디오 ↗
          </Link>
          <Link href="/pop/meta/template-apply" className="pmx-btn">
            재적용 ↗
          </Link>
          <button type="button" onClick={load} className="pmx-btn">
            {loading ? "조회 중…" : "새로고침"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-[4px] border border-[var(--pmx-danger)] bg-[var(--pmx-danger-soft)] px-3 py-2 text-[13px] font-semibold text-[var(--pmx-danger)]">
          {error}
        </p>
      ) : null}

      {/* §3.1 등록 순서 안내 */}
      <section className="rounded-[4px] border border-[var(--pmx-line)] border-t-2 border-t-[var(--pmx-primary)] bg-[var(--pmx-info-soft)] px-3 py-2.5">
        <h2 className="pmx-section mb-1">등록 순서 안내</h2>
        <p className="text-[12.5px] leading-relaxed text-[var(--pmx-ink)]">
          ① 공정로케이션 (선행 없음) → ② 공정명 마스터 → ③ 공정흐름유형+Item (②선행) → ④ 공정명
          디테일 매핑 (①+③선행) → ⑤ 공정템플릿+Item (③선행+품목중분류) → ⑥ 공정템플릿계획
          (⑤선행).
        </p>
      </section>

      {/* 6단계 카드 */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {STEP_DEFS.map((step) => {
          const count = summary ? step.count(summary.steps) : null;
          const badge = summary && step.missingBadge ? step.missingBadge(summary.steps) : null;
          return (
            <div
              key={step.no}
              className="flex flex-col gap-1.5 rounded-[4px] border border-[var(--pmx-line)] border-t-2 border-t-[var(--pmx-primary)] bg-[var(--pmx-surface)] p-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[var(--pmx-ink)]">
                  {step.no} {step.title}
                </span>
                <Link
                  href={step.href}
                  className="text-[11px] text-[var(--pmx-primary-hi)] hover:underline"
                >
                  화면으로 ↗
                </Link>
              </div>
              <p className="text-[11px] text-[var(--pmx-faint)]">선행: {step.predecessor}</p>
              <p className="text-[22px] font-bold tabular-nums text-[var(--pmx-ink)]">
                {count == null ? (loading ? "…" : "-") : count.toLocaleString()}
                <span className="ml-1 text-[11px] font-normal text-[var(--pmx-faint)]">건</span>
              </p>
              {badge ? <span className="w-fit pmx-chip pmx-chip-mod">{badge}</span> : null}
            </div>
          );
        })}
      </section>

      {/* R1/R2 위반 목록 */}
      <MetaPanel
        title={`R1/R2 위반${summary ? ` (${summary.violations.length}건)` : ""}`}
        actions={
          <Link
            href="/pop/meta/template-studio"
            className="text-[12px] text-[var(--pmx-primary-hi)] hover:underline"
          >
            스튜디오에서 확인 ↗
          </Link>
        }
      >
        {summary && summary.violations.length > 0 ? (
          <ul className="divide-y divide-[var(--pmx-line)]">
            {summary.violations.map((v, idx) => (
              <li
                key={`${v.templateSeq}-${v.rule}-${idx}`}
                className="flex items-center justify-between px-1 py-1.5 text-[12.5px]"
              >
                <span className="flex items-center gap-2">
                  <span className={ruleBadgeCls(v.rule)}>{v.rule}</span>
                  <span className="text-[var(--pmx-ink)]">{v.templateName}</span>
                  <span className="text-[var(--pmx-faint)]">(TemplateSeq {v.templateSeq})</span>
                </span>
                <span className="font-semibold text-[var(--pmx-muted)]">{v.count}건</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-4 text-center text-[12px] text-[var(--pmx-faint)]">
            {loading ? "조회 중…" : "위반 없음"}
          </p>
        )}
      </MetaPanel>

      {/* usage 상위 10 */}
      <MetaPanel
        title={`템플릿 사용 현황 (planCount 상위 ${USAGE_TOP_N})`}
        actions={
          <Link
            href="/pop/meta/template-studio"
            className="text-[12px] text-[var(--pmx-primary-hi)] hover:underline"
          >
            스튜디오에서 편집 ↗
          </Link>
        }
      >
        <div className="overflow-auto rounded-[4px] border border-[var(--pmx-line)]">
          <table className="pmx-grid w-full border-collapse">
            <thead>
              <tr>
                {["템플릿", "버전", "상태", "계획수", "진행계획수"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {usageTop.map((u) => {
                const badge = statusBadge(u.status);
                return (
                  <tr key={u.templateSeq}>
                    <td className="whitespace-nowrap">
                      {u.templateName}
                      <span className="ml-1 text-[var(--pmx-faint)]">({u.templateSeq})</span>
                    </td>
                    <td className="whitespace-nowrap">
                      {u.version == null ? "—" : `v${u.version}`}
                    </td>
                    <td className="whitespace-nowrap">
                      {badge ? (
                        <span className={badge.cls}>{badge.label}</span>
                      ) : (
                        <span className="text-[var(--pmx-faint)]">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap font-mono tabular-nums text-[var(--pmx-muted)]">
                      {u.planCount.toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap font-mono tabular-nums text-[var(--pmx-muted)]">
                      {u.startedPlanCount.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
              {usageTop.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-2 py-4 text-center text-[12px] text-[var(--pmx-faint)]">
                    {loading ? "조회 중…" : "사용 이력이 없습니다"}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </MetaPanel>
    </main>
  );
}

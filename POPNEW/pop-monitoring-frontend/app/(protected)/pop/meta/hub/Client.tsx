"use client";
// app/(protected)/pop/meta/hub/Client.tsx
// POP 공정 메타 워크벤치 허브 — §3.1 5단계(로케이션→공정→공정흐름→매핑→템플릿) 체인 조회 전용 대시보드.
// 6단계 카드(§3.1 등록순서 문구 그대로) + R1/R2 위반 목록 + usage 상위 10 테이블 + 각 화면 딥링크.
// 쓰기 없음 — GET /api/pop/meta/hub/summary(Task 3) 단일 호출.

import { useEffect, useState } from "react";
import Link from "next/link";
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold">POP 공정 메타 워크벤치</h1>
          <p className="text-[12px] text-gray-500">
            공정로케이션→공정명→공정흐름유형→매핑→템플릿→템플릿계획 등록 체인 현황(조회 전용)
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/pop/meta/template-studio"
            className="flex h-8 items-center rounded border border-gray-300 bg-white px-3 text-sm hover:bg-gray-50"
          >
            템플릿 스튜디오 ↗
          </Link>
          <Link
            href="/pop/meta/template-apply"
            className="flex h-8 items-center rounded border border-gray-300 bg-white px-3 text-sm hover:bg-gray-50"
          >
            재적용 ↗
          </Link>
          <button
            type="button"
            onClick={load}
            className="h-8 rounded border border-gray-300 bg-white px-3 text-sm hover:bg-gray-50"
          >
            {loading ? "조회 중…" : "새로고침"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-700">
          {error}
        </p>
      ) : null}

      {/* §3.1 등록 순서 안내 */}
      <section className="border border-gray-200 bg-gray-50 px-3 py-2">
        <h2 className="mb-1 text-[12px] font-bold text-gray-600">등록 순서 안내</h2>
        <p className="text-[12.5px] leading-relaxed text-gray-700">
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
            <div key={step.no} className="flex flex-col gap-1.5 border border-gray-200 bg-white p-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-gray-800">
                  {step.no} {step.title}
                </span>
                <Link href={step.href} className="text-[11px] text-blue-600 hover:underline">
                  화면으로 ↗
                </Link>
              </div>
              <p className="text-[11px] text-gray-400">선행: {step.predecessor}</p>
              <p className="text-2xl font-bold text-gray-900">
                {count == null ? (loading ? "…" : "-") : count.toLocaleString()}
                <span className="ml-1 text-[11px] font-normal text-gray-400">건</span>
              </p>
              {badge ? (
                <span className="w-fit rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-700">
                  {badge}
                </span>
              ) : null}
            </div>
          );
        })}
      </section>

      {/* R1/R2 위반 목록 */}
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-gray-700">
            R1/R2 위반 {summary ? `(${summary.violations.length}건)` : ""}
          </h2>
          <Link
            href="/pop/meta/template-studio"
            className="text-[12px] text-blue-600 hover:underline"
          >
            스튜디오에서 확인 ↗
          </Link>
        </div>
        <div className="border border-gray-200">
          {summary && summary.violations.length > 0 ? (
            <ul className="divide-y divide-gray-100">
              {summary.violations.map((v, idx) => (
                <li
                  key={`${v.templateSeq}-${v.rule}-${idx}`}
                  className="flex items-center justify-between px-3 py-1.5 text-[12.5px]"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-1.5 py-0.5 text-[10.5px] font-bold ${ruleBadgeCls(v.rule)}`}
                    >
                      {v.rule}
                    </span>
                    <span className="text-gray-700">{v.templateName}</span>
                    <span className="text-gray-400">(TemplateSeq {v.templateSeq})</span>
                  </span>
                  <span className="font-semibold text-gray-600">{v.count}건</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-4 text-center text-[12px] text-gray-400">
              {loading ? "조회 중…" : "위반 없음"}
            </p>
          )}
        </div>
      </section>

      {/* usage 상위 10 */}
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-gray-700">
            템플릿 사용 현황 (planCount 상위 {USAGE_TOP_N})
          </h2>
          <Link
            href="/pop/meta/template-studio"
            className="text-[12px] text-blue-600 hover:underline"
          >
            스튜디오에서 편집 ↗
          </Link>
        </div>
        <div className="overflow-auto border border-gray-200">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {["템플릿", "버전", "상태", "계획수", "진행계획수"].map((h) => (
                  <th
                    key={h}
                    className="whitespace-nowrap border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left text-[11px] font-bold text-gray-500"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {usageTop.map((u) => {
                const badge = statusBadge(u.status);
                return (
                  <tr key={u.templateSeq} className="border-b border-gray-100">
                    <td className="whitespace-nowrap px-2 py-1 text-[12px] text-gray-700">
                      {u.templateName}
                      <span className="ml-1 text-gray-400">({u.templateSeq})</span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-[12px] text-gray-700">
                      {u.version == null ? "—" : `v${u.version}`}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-[12px]">
                      {badge ? (
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[10.5px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-[12px] text-gray-700">
                      {u.planCount.toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-[12px] text-gray-700">
                      {u.startedPlanCount.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
              {usageTop.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-2 py-4 text-center text-[12px] text-gray-400">
                    {loading ? "조회 중…" : "사용 이력이 없습니다"}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

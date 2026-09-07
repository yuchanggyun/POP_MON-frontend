"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { OutsrcPageProfile } from "@/lib/auth/outsrcProfiles";
import { OUTSRC_PAGES } from "@/lib/auth/outsrcProfiles";
import {
  BTN_BASE,
  CARD,
  CARD_ACCENT,
  CARD_HEADER,
  EMPTY_TEXT,
  HINT,
  LOAD_ERROR,
  PAGE_BG,
  SECTION_BAR,
  SECTION_TITLE,
  TD_BASE,
  TH,
  TYPE,
} from "../../work-entry/_line/lineTheme";
import { outsrcApiFor } from "./outsrcApi";
import { WORK_STATUS } from "./types";
import type { StatusRow } from "./types";

/**
 * 붐제관 전체 공정진행현황 — 읽기 전용.
 *
 * ★ 실적 입력 화면과 **같은 디자인 정본**(`_line/lineTheme`)을 쓴다.
 *
 * 표준 경로로는 이 데이터를 볼 수 없다 — 가상지시 실적은 매핑 전까지 실테이블에 없다.
 */

/** 구역 열 순서 — 공정 흐름 순(제관 → 쇼트하도) */
const ZONE_COLUMNS = [97, 98, 99, 100, 101, 102, 103];

const ZONE_LABEL: Record<number, string> = Object.fromEntries(
  OUTSRC_PAGES.map((p) => [p.procLocSeq, p.procName]),
);

const TD_C = `h-9 ${TD_BASE} text-center text-[13px]`;

type Cell = {
  done: number;
  running: number;
  total: number;
  /** 지금 작업중인 단(段) 번호 — 여러 개면 가장 작은 것 */
  runningStep: number | null;
  /** 완료된 단 중 가장 큰 번호 — 「어디까지 갔나」 */
  doneStep: number | null;
};

/**
 * 공정명에서 단(段) 번호를 뽑는다 — 붐제관 공정은 `CP_붐제관_4단 …` 형태다.
 * 번호가 없는 공정(비파괴 등)은 null 이며 단 표기에서 빠진다.
 */
function stepNo(procName: string): number | null {
  const m = /(\d+)\s*단/.exec(procName ?? "");
  return m ? Number(m[1]) : null;
}

/**
 * 셀 표시 — **수량과 단을 함께** 보여준다.
 * 색은 ERP 정본 6색 안에서 고르고 글자는 검정 고정(대비).
 *
 * · 완료   `6/6 완료`
 * · 진행중 `3/6 · 4단`   ← 지금 몇 단을 하고 있는지
 * · 일부   `3/6 · 3단까지` ← 어디까지 갔는지
 * · 대기   `0/6`
 */
function cellTone(c: Cell | undefined): { bg: string; text: string } {
  if (!c || c.total === 0) return { bg: "#ffffff", text: "—" };
  const qty = `${c.done}/${c.total}`;
  if (c.done === c.total) return { bg: "#C6E0B4", text: `${qty} 완료` };
  if (c.running > 0) {
    return {
      bg: "#BDD7EE",
      text: c.runningStep !== null ? `${qty} · ${c.runningStep}단` : `${qty} 진행`,
    };
  }
  if (c.done > 0) {
    return {
      bg: "#FECC4B",
      text: c.doneStep !== null ? `${qty} · ${c.doneStep}단까지` : qty,
    };
  }
  return { bg: "#ffffff", text: qty };
}

export default function OutsrcStatusClient({
  profile,
}: {
  profile: OutsrcPageProfile;
}) {
  const outsrcApi = useMemo(() => outsrcApiFor(profile.slug), [profile.slug]);
  const [rows, setRows] = useState<StatusRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await outsrcApi.statusProcs();
        if (!cancelled) setRows(data ?? []);
      } catch (e) {
        if (!cancelled) {
          setRows([]);
          setError(e instanceof Error ? e.message : "현황을 불러오지 못했습니다.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [outsrcApi]);

  /** 지시(호기) × 구역 크로스탭 */
  const table = useMemo(() => {
    const orders = new Map<
      number,
      { no: string; model: string; serial: string | null; cells: Map<number, Cell> }
    >();
    for (const r of rows) {
      const entry =
        orders.get(r.VirtOrderSeq) ?? {
          no: r.VirtOrderNo,
          model: r.ModelName,
          serial: r.SerialNo,
          cells: new Map<number, Cell>(),
        };
      const cell = entry.cells.get(r.ProcLocSeq) ?? {
        done: 0,
        running: 0,
        total: 0,
        runningStep: null,
        doneStep: null,
      };
      cell.total += 1;
      const step = stepNo(r.ProcName);
      if (r.WorkStatus === WORK_STATUS.DONE) {
        cell.done += 1;
        // 완료된 단 중 가장 큰 번호 = 어디까지 갔나
        if (step !== null && (cell.doneStep === null || step > cell.doneStep)) {
          cell.doneStep = step;
        }
      } else if (r.WorkStatus === WORK_STATUS.RUNNING) {
        cell.running += 1;
        // 동시에 여러 단이 돌면 가장 앞선(작은) 단을 대표로 보인다
        if (step !== null && (cell.runningStep === null || step < cell.runningStep)) {
          cell.runningStep = step;
        }
      }
      entry.cells.set(r.ProcLocSeq, cell);
      orders.set(r.VirtOrderSeq, entry);
    }
    return [...orders.entries()].map(([seq, v]) => ({ seq, ...v }));
  }, [rows]);

  return (
    <div
      className="flex h-screen flex-col gap-1.5 overflow-hidden p-1.5"
      style={{ backgroundColor: PAGE_BG }}
    >
      <div className={`${CARD} ${CARD_ACCENT} shrink-0`}>
        <div className={`${CARD_HEADER} flex flex-wrap items-center gap-3`}>
          <span className={SECTION_BAR} />
          <h1 className={SECTION_TITLE}>
            CP 붐제관 전체 공정진행현황 · {profile.vendorName} · {profile.procName}
          </h1>
          <span className={HINT}>
            읽기 전용 · 셀 표기 = 완료수/전체 · 진행단
          </span>
          <Link
            href={`/pop/outsourcing/${profile.slug}`}
            className={`${BTN_BASE} ${TYPE.T4} ml-auto h-9 px-3`}
          >
            실적 입력으로
          </Link>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className={`${CARD} shrink-0 px-3 py-2 text-[14px] font-bold`}
          style={{ color: LOAD_ERROR }}
        >
          {error}
        </div>
      ) : null}

      <div className={`${CARD} min-h-0 flex-1 overflow-auto`}>
        {loading ? (
          <p
            className="px-3 py-8 text-center text-[13px] font-semibold"
            style={{ color: EMPTY_TEXT }}
          >
            불러오는 중…
          </p>
        ) : table.length === 0 ? (
          <p
            className="px-3 py-8 text-center text-[13px] font-semibold"
            style={{ color: EMPTY_TEXT }}
          >
            진행 중인 작업지시가 없습니다.
          </p>
        ) : (
          <table className="w-full table-fixed border-collapse whitespace-nowrap">
            <colgroup>
              <col style={{ width: 220 }} />
              {ZONE_COLUMNS.map((z) => (
                <col key={z} style={{ width: 96 }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className={`${TH} text-left`}>작업지시 · 기종</th>
                {ZONE_COLUMNS.map((z) => (
                  <th
                    key={z}
                    className={TH}
                    style={
                      z === profile.procLocSeq
                        ? { color: "#18202b", textDecoration: "underline" }
                        : undefined
                    }
                  >
                    {ZONE_LABEL[z] ?? z}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.map((o) => (
                <tr key={o.seq}>
                  <td className={`h-9 ${TD_BASE} text-left text-[13px]`}>
                    <span className="font-bold">{o.no}</span>
                    <span className="ml-2 text-[11px]" style={{ color: EMPTY_TEXT }}>
                      {o.model}
                      {o.serial ? ` · ${o.serial}` : ""}
                    </span>
                  </td>
                  {ZONE_COLUMNS.map((z) => {
                    const tone = cellTone(o.cells.get(z));
                    return (
                      <td
                        key={z}
                        className={`${TD_C} font-bold`}
                        style={{ backgroundColor: tone.bg, color: "#000000" }}
                      >
                        {tone.text}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

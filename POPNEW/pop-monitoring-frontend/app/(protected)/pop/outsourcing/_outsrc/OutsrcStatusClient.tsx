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
import { WORK_STATUS } from "./types";
import type { StatusRow } from "./types";

/**
 * 붐제관 전체 공정진행현황 — 읽기 전용.
 *
 * ★ 행을 **호기 × 단(段)** 으로 쪼갠다 — 「1단이 어디까지 갔나」를 한 줄로 읽기 위해서다.
 *   열은 공정 흐름 순(제관 → 쇼트하도)이므로, 한 행을 왼쪽에서 오른쪽으로 훑으면
 *   그 단이 어느 공정까지 왔는지 바로 보인다.
 *
 * 가상 작업지시번호는 표시하지 않는다 — 현장이 쓰는 식별자는 **기종·호기**다.
 *
 * 표준 경로로는 이 데이터를 볼 수 없다 — 가상지시 실적은 매핑 전까지 실테이블에 없다.
 */

/** 구역 열 순서 — 공정 흐름 순 */
const ZONE_COLUMNS = [97, 98, 99, 100, 101, 102, 103];

const ZONE_LABEL: Record<number, string> = Object.fromEntries(
  OUTSRC_PAGES.map((p) => [p.procLocSeq, p.procName]),
);

const TD_C = `h-9 ${TD_BASE} text-center text-[13px]`;
/**
 * 구역 셀 — 높이를 고정하지 않는다. 상태 칩 아래에 계획·시작·종료 3줄이 붙으므로
 * `h-9` 로 묶으면 날짜가 셀 밖으로 삐져나간다. 행 높이는 내용이 정한다.
 */
const TD_Z = `${TD_BASE} text-center text-[13px]`;

/** 단이 아닌 공정(비파괴 등)을 모으는 자리 — 표의 맨 아래 「검사」 행이다 */
const NO_STEP = 9999;

/** 단 번호의 상한. 이보다 큰 순번은 단이 아니라 검사 공정이다 */
const MAX_STEP = 6;

/**
 * 그 공정이 몇 단인가 — `ProcTypeProcNo` 가 곧 단이다.
 *
 * 예전에는 공정명에서 `(\d+)단` 을 정규식으로 뽑았다. 이름 표기가 바뀌면 조용히
 * 「검사」 행으로 굴러떨어지므로 계획행의 순번을 쓴다.
 * 기종에 없는 단은 서버가 이미 걸러 보내지 않는다.
 */
function stepNo(procNo: number | null | undefined): number {
  if (procNo === null || procNo === undefined) return NO_STEP;
  return procNo > MAX_STEP ? NO_STEP : procNo;
}


type CellState = {
  status: number | null;
  endYn: string | null;
  /** 계획 시작·종료 — 실적이 없어도 있다 */
  planSrt: string | null;
  planEnd: string | null;
  /** 실적 시작·종료 */
  stDate: string | null;
  endDate: string | null;
};

/** `YYYYMMDD` → `MM/DD`. 셀이 좁아 연도는 접는다(같은 표 안에서 연도가 섞이는 일은 드물다) */
function md(v: string | null | undefined): string {
  const t = (v ?? "").trim();
  return t.length === 8 ? `${t.slice(4, 6)}/${t.slice(6, 8)}` : "";
}

/**
 * 셀 표시 — 그 단·그 구역의 상태 하나.
 *
 * ★ **완료 체크(`EndYN`)가 진행상태보다 우선**한다. 좌측 표에서 「이 호기의 제관공정이 끝났다」를
 *   누르면 그 값이 서고, 현황은 그것을 곧바로 보여야 한다. 이전 판은 `WorkStatus` 만 봐서
 *   완료를 눌러도 현황이 그대로였고 「데이터가 안 맞는다」로 나타났다.
 *
 * 진행상태만 있고 완료가 아직이면 「종료」로 구분해 보인다 — 작업은 끝났지만
 * 구역 완료는 안 눌린 상태다(실테이블에서도 흔한 조합이다).
 */
function cellOf(c: CellState | undefined): { bg: string; label: string } | null {
  if (!c) return null;
  if (c.endYn === "1") return { bg: "#C6E0B4", label: "완료" };
  const status = c.status;
  if (status === null || status === undefined) return null;
  if (status === WORK_STATUS.RUNNING) return { bg: "#BDD7EE", label: "작업중" };
  if (status === WORK_STATUS.DONE) return { bg: "#DDEBD3", label: "종료" };
  if (status === WORK_STATUS.STOPPED) return { bg: "#FECC4B", label: "중단" };
  if (status === WORK_STATUS.AUTO_END) return { bg: "#D9D9D9", label: "자동종료" };
  if (status === WORK_STATUS.IDLE) return { bg: "#D9D9D9", label: "비가동" };
  return { bg: "#D9D9D9", label: "-" };
}

type StepRow = {
  step: number;
  /** 구역 → 그 공정의 상태(공정이 없으면 키 자체가 없다) */
  zones: Map<number, CellState>;
};
type OrderBlock = {
  seq: number;
  model: string;
  serial: string | null;
  steps: StepRow[];
};

/**
 * 셀의 날짜 3줄 — **계획 / 시작 / 종료**.
 *
 * 계획은 계획행에 늘 있으므로 실적이 없어도 보인다(계획 대비 지연을 그 자리에서 읽는다).
 * 시작·종료는 실적행이 있어야 나오며, 없는 줄은 아예 그리지 않는다 —
 * 빈 줄을 채우면 표가 두 배로 길어지고 읽을 것이 늘지 않는다.
 */
function DateLines({ cell }: { cell: CellState }) {
  const rows: [string, string][] = [];
  const plan = md(cell.planSrt);
  if (plan) rows.push(["계", plan]);
  const st = md(cell.stDate);
  if (st) rows.push(["시", st]);
  const en = md(cell.endDate);
  if (en) rows.push(["종", en]);
  if (rows.length === 0) return null;
  return (
    <span
      className="flex flex-col items-center leading-[1.15] tabular-nums"
      style={{ fontSize: 10, color: EMPTY_TEXT }}
    >
      {rows.map(([k, v]) => (
        <span key={k}>
          {k} {v}
        </span>
      ))}
    </span>
  );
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

  /** 호기 × 단 블록 */
  const blocks = useMemo<OrderBlock[]>(() => {
    const byOrder = new Map<
      number,
      {
        model: string;
        serial: string | null;
        steps: Map<number, Map<number, CellState>>;
      }
    >();
    for (const r of rows) {
      const o =
        byOrder.get(r.VirtOrderSeq) ?? {
          model: r.ModelName,
          serial: r.SerialNo,
          steps: new Map<number, Map<number, CellState>>(),
        };
      const step = stepNo(r.ProcTypeProcNo);
      const zones = o.steps.get(step) ?? new Map<number, CellState>();
      zones.set(r.ProcLocSeq, {
        status: r.WorkStatus,
        endYn: r.EndYN,
        planSrt: r.PlanSrtDate,
        planEnd: r.PlanEndDate,
        stDate: r.WorkingSTDate,
        endDate: r.WorkingENDDate,
      });
      o.steps.set(step, zones);
      byOrder.set(r.VirtOrderSeq, o);
    }
    return [...byOrder.entries()].map(([seq, o]) => ({
      seq,
      model: o.model,
      serial: o.serial,
      steps: [...o.steps.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([step, zones]) => ({ step, zones })),
    }));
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
            읽기 전용 · 한 행 = 한 단(段) · 계=계획 시작 / 시=실적 시작 / 종=실적 종료
          </span>
          <Link
            href={`/pop/outsourcing/${profile.slug}/steps`}
            className={`${BTN_BASE} ${TYPE.T4} ml-auto h-9 px-3`}
          >
            기종별 단수
          </Link>
          <Link
            href={`/pop/outsourcing/${profile.slug}`}
            className={`${BTN_BASE} ${TYPE.T4} h-9 px-3`}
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
        ) : blocks.length === 0 ? (
          <p
            className="px-3 py-8 text-center text-[13px] font-semibold"
            style={{ color: EMPTY_TEXT }}
          >
            진행 중인 작업지시가 없습니다.
          </p>
        ) : (
          <table className="w-full table-fixed border-collapse whitespace-nowrap">
            <colgroup>
              <col style={{ width: 250 }} />
              <col style={{ width: 62 }} />
              {ZONE_COLUMNS.map((z) => (
                <col key={z} style={{ width: 92 }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className={`${TH} text-left`}>기종 · 호기</th>
                <th className={TH}>단</th>
                {ZONE_COLUMNS.map((z) => (
                  <th
                    key={z}
                    className={TH}
                    style={{
                      minWidth: 84,
                      ...(z === profile.procLocSeq
                        ? { color: "#18202b", textDecoration: "underline" }
                        : {}),
                    }}
                  >
                    {ZONE_LABEL[z] ?? z}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {blocks.map((b) =>
                b.steps.map((s, i) => (
                  <tr key={`${b.seq}-${s.step}`}>
                    {i === 0 ? (
                      // 호기·기종은 블록당 한 번만 — 현장 식별자이므로 크게 둔다
                      // (호기 22px · 기종 17px). 지시번호는 표시하지 않는다.
                      <td
                        rowSpan={b.steps.length}
                        className={`${TD_BASE} border-r px-3 text-left align-middle`}
                      >
                        <div className={TYPE.T6}>{b.serial ?? "호기 미지정"}</div>
                        <div className={TYPE.T5} style={{ color: "#3a4553" }}>
                          {b.model}
                        </div>
                      </td>
                    ) : null}
                    <td className={`${TD_C} font-bold`}>
                      {s.step === NO_STEP ? "검사" : `${s.step}단`}
                    </td>
                    {ZONE_COLUMNS.map((z) => {
                      const st = s.zones.get(z);
                      const cell = st ? cellOf(st) : null;
                      return (
                        <td key={z} className={TD_Z}>
                          {!st ? (
                            <span style={{ color: EMPTY_TEXT }}>—</span>
                          ) : (
                            <div className="flex flex-col items-center gap-0.5 py-0.5">
                              {cell ? (
                                <span
                                  className={CHIP_BASE}
                                  style={chipStyle(cell.bg)}
                                >
                                  {cell.label}
                                </span>
                              ) : (
                                <span style={{ color: EMPTY_TEXT }}>대기</span>
                              )}
                              <DateLines cell={st} />
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                )),
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

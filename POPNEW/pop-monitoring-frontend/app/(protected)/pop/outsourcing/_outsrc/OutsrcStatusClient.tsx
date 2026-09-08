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
  CTL,
  EMPTY_TEXT,
  FIELD_LABEL,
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
import { ZONE_COLUMNS_BY_FAMILY, stepLabel, stepNoFor } from "./statusRows";
import { t } from "./terms";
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

/**
 * 구역 열 순서·단 규칙은 family(붐/프레임) 별로 갈린다 — `./statusRows.ts` 참조.
 * 절단·절단가공(104·105)은 나중에 추가됐지만 흐름상 제관보다 **앞**이라 맨 왼쪽에 둔다.
 * 한 행을 왼쪽에서 오른쪽으로 훑으면 그 단이 어디까지 왔는지 읽히는 것이 이 표의 전부이므로,
 * 번호 순으로 두면 표가 거짓말을 한다.
 *
 * ⚠ 흐름의 정본은 각 템플릿의 `EVDM_TPDPOPTemplateItem.ProcNo` 다.
 *   등록이 끝나면 `outsrc_kangho/verify_zones.py`(붐)·`outsrc_frame/verify_zones.py`(프레임)가
 *   이 순서와 대조한다.
 */

const ZONE_LABEL: Record<number, string> = Object.fromEntries(
  OUTSRC_PAGES.map((p) => [p.procLocSeq, p.procName]),
);

const TD_C = `h-9 ${TD_BASE} text-center text-[13px]`;
/** 구역 셀 — 상태 칩과 날짜가 한 줄에 들어가므로 행 높이는 다시 한 줄이다 */
const TD_Z = `h-9 ${TD_BASE} text-center text-[13px]`;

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

/**
 * `YYYYMMDD` → `YYYY-MM-DD`.
 *
 * 연도를 접지 않는다 — 이 표의 실적은 2024-05 부터 2026 까지 걸쳐 있어
 * `05/22` 만 보면 어느 해인지 알 수 없다(실측: 계획 20240522~20261204).
 */
function ymd(v: string | null | undefined): string {
  const t = (v ?? "").trim();
  return t.length === 8
    ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`
    : "";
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
  if (status === WORK_STATUS.RUNNING) return { bg: "#BDD7EE", label: t("작업중") };
  if (status === WORK_STATUS.DONE) return { bg: "#DDEBD3", label: t("종료") };
  if (status === WORK_STATUS.STOPPED) return { bg: "#FECC4B", label: "중단" };
  if (status === WORK_STATUS.AUTO_END) return { bg: "#D9D9D9", label: t("자동종료") };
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
 * 셀의 날짜 — **한 줄**로 편다. 칸이 넓어 쌓을 이유가 없고,
 * 쌓으면 행이 4줄 높이가 되어 한 화면에 들어오는 호기 수가 줄어든다.
 *
 * 계획은 계획행에 늘 있으므로 실적이 없어도 보인다(계획 대비 지연을 그 자리에서 읽는다).
 * 시작·종료는 실적행이 있어야 나오며, 없는 항목은 아예 쓰지 않는다.
 */
function DateLine({ cell }: { cell: CellState }) {
  const parts: string[] = [];
  const plan = ymd(cell.planSrt);
  if (plan) parts.push(`계 ${plan}`);
  const st = ymd(cell.stDate);
  if (st) parts.push(`착 ${st}`);   // 착수(실적 시작) — 발주 용어(terms.ts 범례와 맞춘다)
  const en = ymd(cell.endDate);
  if (en) parts.push(`완 ${en}`);   // 완료(실적 종료)
  if (parts.length === 0) return null;
  return (
    <span
      className="whitespace-nowrap tabular-nums"
      style={{ fontSize: 11, color: EMPTY_TEXT }}
    >
      {parts.join(" · ")}
    </span>
  );
}

export default function OutsrcStatusClient({
  profile,
}: {
  profile: OutsrcPageProfile;
}) {
  const outsrcApi = useMemo(() => outsrcApiFor(profile.slug), [profile.slug]);
  const zoneColumns = ZONE_COLUMNS_BY_FAMILY[profile.family];
  const [rows, setRows] = useState<StatusRow[]>([]);
  /** 조회 조건 — 서버 왕복 없이 이미 받은 행을 좁힌다(한 번 받으면 340호기가 전부 있다) */
  const [modelQ, setModelQ] = useState("");
  const [serialQ, setSerialQ] = useState("");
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

  /** 조회 조건에 쓸 기종 목록 — 받은 데이터에서 뽑는다(따로 마스터를 부르지 않는다) */
  const modelOptions = useMemo(
    () => [...new Set(rows.map((r) => r.ModelName).filter(Boolean))].sort(),
    [rows],
  );

  /**
   * 조회 조건 적용 — 기종은 정확히, 호기는 **부분일치**다.
   * 현장은 「1042」 를 기억하지 `CP42RZ1-1042` 를 외우지 않는다.
   */
  const shown = useMemo(() => {
    const sq = serialQ.trim();
    if (!modelQ && !sq) return rows;
    return rows.filter(
      (r) =>
        (!modelQ || r.ModelName === modelQ) &&
        (!sq || (r.SerialNo ?? "").includes(sq)),
    );
  }, [rows, modelQ, serialQ]);

  /**
   * 호기 × 단 블록.
   *
   * ★ 묶는 키가 **지시번호가 아니라 (기종, 호기)** 다. 강호산업(절단·절단가공)은
   *   별도 템플릿으로 구성되므로 같은 호기가 지시를 둘 갖게 된다 — 지시로 묶으면
   *   한 호기가 표에서 두 줄로 갈라져, 「이 호기가 어디까지 왔나」를 한 줄로 읽는다는
   *   이 표의 전제가 무너진다.
   *
   *   실측(ERP-DB-MAIN/EVDM · 2026-09-07 · READ-ONLY): 지금은 (기종,호기) 중복이
   *   **0건**이라 화면은 그대로다.
   */
  const blocks = useMemo<OrderBlock[]>(() => {
    const byUnit = new Map<
      string,
      {
        seq: number;
        model: string;
        serial: string | null;
        steps: Map<number, Map<number, CellState>>;
      }
    >();
    for (const r of shown) {
      const key = `${r.ModelName}|${r.SerialNo ?? ""}`;
      const o =
        byUnit.get(key) ?? {
          seq: r.VirtOrderSeq,
          model: r.ModelName,
          serial: r.SerialNo,
          steps: new Map<number, Map<number, CellState>>(),
        };
      const step = stepNoFor(profile.family, r.ProcTypeProcNo);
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
      byUnit.set(key, o);
    }
    return [...byUnit.values()].map((o) => ({
      seq: o.seq,
      model: o.model,
      serial: o.serial,
      steps: [...o.steps.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([step, zones]) => ({ step, zones })),
    }));
  }, [shown, profile.family]);

  /**
   * **단 구분이 없는 구역** — 그 구역 전체에서 순번이 1 하나뿐인 곳.
   *
   * 절단·절단가공(강호산업)이 그렇다 — 공정이 1개이고 호기 전체에 한 번 일어난다.
   * 그런 구역을 1단 행에만 그리면 「1단만 절단됐다」로 읽힌다. 데이터에서 판정해
   * 블록 전체에 걸쳐(rowSpan) 한 번만 그린다 — 단 축이 적용되지 않는 구역임이 보인다.
   */
  const stepLessZones = useMemo(() => {
    const maxNo = new Map<number, number>();
    for (const r of rows) {
      const n = r.ProcTypeProcNo ?? 0;
      maxNo.set(r.ProcLocSeq, Math.max(maxNo.get(r.ProcLocSeq) ?? 0, n));
    }
    return new Set([...maxNo.entries()].filter(([, n]) => n === 1).map(([z]) => z));
  }, [rows]);

  const totalOrders = useMemo(
    () => new Set(rows.map((r) => r.VirtOrderSeq)).size,
    [rows],
  );

  return (
    <div
      className="flex h-screen flex-col gap-1.5 overflow-hidden p-1.5"
      style={{ backgroundColor: PAGE_BG }}
    >
      <div className={`${CARD} ${CARD_ACCENT} shrink-0`}>
        <div className={`${CARD_HEADER} flex flex-wrap items-center gap-3`}>
          <span className={SECTION_BAR} />
          <h1 className={SECTION_TITLE}>
            {t(
              profile.family === "frame"
                ? `CP 프레임제관(${profile.plant}공장) 전체 공정진행현황`
                : "CP 붐제관 전체 공정진행현황",
            )}{" "}
            · {profile.vendorName} · {profile.procName}
          </h1>
          <span className={HINT}>
            읽기 전용 · {profile.family === "frame" ? "한 행 = 한 호기" : "한 행 = 한 단(段)"} · {t("계=계획 시작 / 시=실적 시작 / 종=실적 종료")}
          </span>
          {profile.family === "boom" ? (
            <Link
              href={`/pop/outsourcing/${profile.slug}/steps`}
              className={`${BTN_BASE} ${TYPE.T4} ml-auto h-9 px-3`}
            >
              기종별 단수
            </Link>
          ) : (
            <span className="ml-auto" />
          )}
          <Link
            href={`/pop/outsourcing/${profile.slug}`}
            className={`${BTN_BASE} ${TYPE.T4} h-9 px-3`}
          >
            {t("실적 입력으로")}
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

      <div className={`${CARD} shrink-0`}>
        <div className="flex flex-wrap items-center gap-2 px-2 py-1.5">
          <span className={FIELD_LABEL}>기종</span>
          <select
            className={`${CTL} w-[180px]`}
            value={modelQ}
            onChange={(e) => setModelQ(e.target.value)}
          >
            <option value="">전체</option>
            {modelOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <span className={`${FIELD_LABEL} ml-2`}>호기</span>
          <input
            className={`${CTL} w-[140px]`}
            value={serialQ}
            onChange={(e) => setSerialQ(e.target.value)}
            placeholder="부분일치 (예: 1042)"
            inputMode="numeric"
          />

          <button
            type="button"
            className={`${BTN_BASE} ${TYPE.T4} h-10 px-3`}
            onClick={() => {
              setModelQ("");
              setSerialQ("");
            }}
            disabled={!modelQ && !serialQ.trim()}
          >
            초기화
          </button>

          <span className={`${HINT} ml-auto`}>
            {modelQ || serialQ.trim()
              ? `${blocks.length} / ${totalOrders} 호기`
              : `${totalOrders} 호기`}
          </span>
        </div>
      </div>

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
            {t("진행 중인 작업지시가 없습니다.")}
          </p>
        ) : (
          <table className="w-full table-fixed border-collapse whitespace-nowrap">
            {/*
              열 폭의 **유일한 정본**이다. `th` 에 minWidth 를 또 걸지 마라 —
              table-fixed 에서 둘이 어긋나면 어느 쪽이 이겼는지 화면을 봐야 안다.
              기종·호기는 읽고 지나가는 칸이라 좁히고, 그만큼 구역 칸에 준다.
              구역 칸에는 상태 칩 + `계/시/종 YYYY-MM-DD` 3개가 한 줄로 들어간다.
            */}
            <colgroup>
              <col style={{ width: 180 }} />
              <col style={{ width: 56 }} />
              {zoneColumns.map((z) => (
                <col key={z} style={{ width: 300 }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className={`${TH} text-left`}>기종 · 호기</th>
                <th className={TH}>{profile.family === "frame" ? "구분" : "단"}</th>
                {zoneColumns.map((z) => (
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
                    {stepLessZones.has(z) && profile.family !== "frame" ? (
                      <div className="text-[10px] font-normal opacity-70">단 구분 없음</div>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* 조건이 아무것도 못 찾았을 때 빈 표만 남으면 고장으로 보인다 */}
              {!loading && blocks.length === 0 && (
                <tr>
                  <td
                    className={`${TD_C} text-center`}
                    colSpan={zoneColumns.length + 2}
                    style={{ color: EMPTY_TEXT }}
                  >
                    {rows.length === 0
                      ? t("진행 중인 작업지시가 없습니다.")
                      : "조회 조건에 맞는 호기가 없습니다."}
                  </td>
                </tr>
              )}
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
                        <div
                          className={`${TYPE.T5} overflow-hidden text-ellipsis`}
                          style={{ color: "#3a4553" }}
                          title={b.model}
                        >
                          {b.model}
                        </div>
                      </td>
                    ) : null}
                    <td className={`${TD_C} font-bold`}>
                      {stepLabel(profile.family, s.step)}
                    </td>
                    {zoneColumns.map((z) => {
                      // 단이 없는 구역은 블록에 한 번만 — 어느 단 행에 있든 끌어온다
                      const stepless = stepLessZones.has(z);
                      if (stepless && i !== 0) return null;
                      const st = stepless
                        ? b.steps.map((x) => x.zones.get(z)).find(Boolean)
                        : s.zones.get(z);
                      const cell = st ? cellOf(st) : null;
                      return (
                        <td
                          key={z}
                          className={TD_Z}
                          rowSpan={stepless ? b.steps.length : undefined}
                        >
                          {!st ? (
                            <span style={{ color: EMPTY_TEXT }}>—</span>
                          ) : (
                            <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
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
                              <DateLine cell={st} />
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

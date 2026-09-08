"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { OutsrcPageProfile } from "@/lib/auth/outsrcProfiles";
import {
  BTN_BASE,
  BTN_PRIMARY_ACTION,
  CARD,
  CARD_ACCENT,
  CARD_HEADER,
  CTL,
  FIELD_LABEL,
  HINT,
  LOAD_ERROR,
  PAGE_BG,
  SECTION_BAR,
  SECTION_TITLE,
  SUMMARY_TEXT,
  TYPE,
} from "../../work-entry/_line/lineTheme";
import { outsrcApiFor } from "./outsrcApi";
import { OrderGridOutsrc, ProcGridOutsrc } from "./outsrcGrids";
import { procAction, PROC_ACTION_LABEL, needsConfirm } from "./procAction";
import { t } from "./terms";
import type { VirtOrderRow, VirtProcRow } from "./types";

/**
 * 외주 실적 입력 화면.
 *
 * ★ 라인 전용 페이지와 **같은 디자인 정본**을 쓴다(`_line/lineTheme`) — 현장 작업자가
 *   이미 그 화면에 익숙하므로 외주만 다른 모양이면 그 자체가 오조작 원인이다.
 *   좌우 2표 + 하단 버튼바라는 골격도 그대로다.
 *
 * 이 화면에 **없는 것**이 설계의 핵심이다:
 *   · 사업장 선택      — 서버가 CP 로 고정한다
 *   · 작업구역 선택    — 서버가 이 페이지의 구역 하나로 고정한다(업체별 담당 공정이 정해져 있다).
 *                       구역 범위는 OUTSRC_ZONE_SCOPE 로 바꿀 수 있고 기본값은 자기 구역이다
 *   · 작업자 선택      — 서버가 업체 슬롯을 배정한다
 *   · 시간 입력·수정   — 서버 관측 시각이 유일한 위조 불가 축이다
 *   · 공수 표시        — 계산값이 신뢰 불가다(날짜를 참조하지 않아 여러 날 작업이 틀린다)
 *   · 공정이상·비가동·멀티작업 — 사내 전용 동작이다
 *
 * 완료는 **구역 단위**다 — 좌측 표에서 「이 호기의 <구역>공정이 끝났다」로 체크한다.
 * 공정 하나하나를 따로 완료하지 않는다(현업 확정).
 */
export default function OutsrcClient({ profile }: { profile: OutsrcPageProfile }) {
  // 사내 로그인 사용자는 외주 세션이 없으므로 화면 식별자를 서버에 함께 보낸다
  const outsrcApi = useMemo(() => outsrcApiFor(profile.slug), [profile.slug]);

  const [orders, setOrders] = useState<VirtOrderRow[]>([]);
  /** 조회 조건 — 서버 왕복 없이 이미 받은 지시를 좁힌다 */
  const [modelQ, setModelQ] = useState("");
  const [serialQ, setSerialQ] = useState("");
  const [orderSeq, setOrderSeq] = useState<number | null>(null);
  const [procs, setProcs] = useState<VirtProcRow[]>([]);
  const [procSerl, setProcSerl] = useState<number | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadingProcs, setLoadingProcs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modelOptions = useMemo(
    () =>
      [...new Set(orders.map((o) => o.ModelName).filter(Boolean))].sort() as string[],
    [orders],
  );

  /**
   * 조회 조건 적용 — 기종은 정확히, 호기는 **부분일치**다.
   * 현장은 「1042」 를 기억하지 `CP42RZ1-1042` 를 외우지 않는다.
   *
   * ★ 걸러도 **선택은 지우지 않는다** — 작업 중에 조건을 바꿨다고 고르던 호기를
   *   잃으면 오른쪽 표가 통째로 비어 그게 더 나쁘다.
   */
  const shownOrders = useMemo(() => {
    const sq = serialQ.trim();
    if (!modelQ && !sq) return orders;
    return orders.filter(
      (o) =>
        (!modelQ || o.ModelName === modelQ) &&
        (!sq || String(o.SerialNo ?? "").includes(sq)),
    );
  }, [orders, modelQ, serialQ]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.VirtOrderSeq === orderSeq) ?? null,
    [orders, orderSeq],
  );
  const selectedProc = useMemo(
    () => procs.find((p) => p.VirtProcSerl === procSerl) ?? null,
    [procs, procSerl],
  );

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    setError(null);
    try {
      const rows = (await outsrcApi.virtOrders()) ?? [];
      setOrders(rows);
      setOrderSeq((prev) =>
        prev !== null && rows.some((r) => r.VirtOrderSeq === prev)
          ? prev
          : (rows[0]?.VirtOrderSeq ?? null),
      );
    } catch (e) {
      setOrders([]);
      setError(e instanceof Error ? e.message : t("작업지시를 불러오지 못했습니다."));
    } finally {
      setLoadingOrders(false);
    }
  }, [outsrcApi]);

  const loadProcs = useCallback(
    async (seq: number) => {
      setLoadingProcs(true);
      setError(null);
      try {
        const rows = (await outsrcApi.virtProcs(seq)) ?? [];
        setProcs(rows);
        setProcSerl((prev) =>
          prev !== null && rows.some((r) => r.VirtProcSerl === prev) ? prev : null,
        );
      } catch (e) {
        setProcs([]);
        setError(e instanceof Error ? e.message : "공정을 불러오지 못했습니다.");
      } finally {
        setLoadingProcs(false);
      }
    },
    [outsrcApi],
  );

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (orderSeq === null) {
      setProcs([]);
      setProcSerl(null);
      return;
    }
    void loadProcs(orderSeq);
  }, [orderSeq, loadProcs]);

  const action = selectedProc ? procAction(selectedProc.WorkStatus) : null;

  async function run(kind: "start" | "end" | "delete") {
    if (orderSeq === null || !selectedProc) return;
    if (kind === "start" && action && needsConfirm(action)) {
      if (
        !window.confirm(
          `${selectedProc.ProcName}\n\n${t("이미 완료된 공정입니다. 다시 시작하시겠습니까?")}`,
        )
      ) {
        return;
      }
    }
    if (kind === "delete") {
      if (
        !window.confirm(`${selectedProc.ProcName}\n\n이 공정의 실적을 삭제하시겠습니까?`)
      ) {
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      if (kind === "start") {
        await outsrcApi.start({
          virtOrderSeq: orderSeq,
          procTypeSeq: selectedProc.ProcTypeSeq,
          procSeq: selectedProc.ProcSeq,
        });
      } else if (selectedProc.VirtWorkSeq !== null) {
        const p = { virtOrderSeq: orderSeq, virtWorkSeq: selectedProc.VirtWorkSeq };
        await (kind === "end" ? outsrcApi.end(p) : outsrcApi.remove(p));
      }
      await loadProcs(orderSeq);
      await loadOrders();
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  /**
   * 구역 단위 완료 — 「이 호기의 <구역>공정이 끝났다」.
   * 공정 하나하나가 아니라 그 호기의 이 구역 전체를 한 번에 세운다.
   */
  async function toggleComplete(
    row: VirtOrderRow,
    procLocSeq: number,
    done: boolean,
  ) {
    setBusy(true);
    setError(null);
    try {
      const r = await outsrcApi.setComplete({
        virtOrderSeq: row.VirtOrderSeq,
        procLocSeq,
        done,
      });
      // 실적이 아직 없는 공정이 남아 있으면 구역이 끝난 것이 아니다 — 그대로 알린다
      if (done && !r.done) {
        setError(
          `실적이 없는 공정이 남아 있어 완료로 표시되지 않습니다 (${r.withWork}/${r.total}).`,
        );
      }
      await loadOrders();
      if (orderSeq !== null) await loadProcs(orderSeq);
    } catch (e) {
      setError(e instanceof Error ? e.message : "완료여부를 바꾸지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  const canStart = !!selectedProc && action !== "end" && !busy;
  const canEnd = !!selectedProc && action === "end" && !busy;
  const canDelete = !!selectedProc && selectedProc.VirtWorkSeq !== null && !busy;

  return (
    <div
      className="flex h-screen flex-col gap-1.5 overflow-hidden p-1.5"
      style={{ backgroundColor: PAGE_BG }}
    >
      {/* 헤더 — 업체·구역 고정 표시 */}
      <div className={`${CARD} ${CARD_ACCENT} shrink-0`}>
        <div className={`${CARD_HEADER} flex flex-wrap items-center gap-3`}>
          <span className={SECTION_BAR} />
          <h1 className={SECTION_TITLE}>
            {profile.family === "frame"
              ? t(`CP 프레임제관(${profile.plant}공장) 외주`)
              : t("CP 붐제관 외주")}{" "}
            · {profile.vendorName} · {profile.procName}
          </h1>
          <Link
            href={`/pop/outsourcing/${profile.slug}/status`}
            className={`${BTN_BASE} ${TYPE.T4} ml-auto h-9 px-3`}
          >
            진행현황
          </Link>
          {profile.family === "boom" ? (
            <Link
              href={`/pop/outsourcing/${profile.slug}/steps`}
              className={`${BTN_BASE} ${TYPE.T4} h-9 px-3`}
            >
              기종별 단수
            </Link>
          ) : null}
        </div>
        {selectedOrder ? (
          <div className="px-2 pb-1.5">
            <span
              className={TYPE.T7}
              style={{ color: SUMMARY_TEXT }}
            >
              {selectedOrder.VirtOrderNo}
              {selectedOrder.ModelName ? ` · ${selectedOrder.ModelName}` : ""}
              {selectedOrder.SerialNo ? ` · ${selectedOrder.SerialNo}` : ""}
              {selectedProc ? ` · ${selectedProc.ProcName}` : ""}
            </span>
          </div>
        ) : null}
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

      {/* 좌우 2표 */}
      <div className="flex min-h-0 flex-1 gap-1.5">
        <div className={`${CARD} flex w-[380px] shrink-0 flex-col overflow-hidden`}>
          {/* 조회 조건 — 좁은 칸이라 두 줄로 나눈다 */}
          <div className="flex shrink-0 flex-col gap-1 border-b border-[#78838f] px-2 py-1.5">
            <div className="flex items-center gap-2">
              <span className={`${FIELD_LABEL} w-8 shrink-0`}>기종</span>
              <select
                className={`${CTL} min-w-0 flex-1`}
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
            </div>
            <div className="flex items-center gap-2">
              <span className={`${FIELD_LABEL} w-8 shrink-0`}>호기</span>
              <input
                className={`${CTL} min-w-0 flex-1`}
                value={serialQ}
                onChange={(e) => setSerialQ(e.target.value)}
                placeholder="부분일치 (예: 1042)"
                inputMode="numeric"
              />
              <button
                type="button"
                className={`${BTN_BASE} ${TYPE.T4} h-10 shrink-0 px-2`}
                onClick={() => {
                  setModelQ("");
                  setSerialQ("");
                }}
                disabled={!modelQ && !serialQ.trim()}
              >
                초기화
              </button>
            </div>
            <span className={HINT}>
              {modelQ || serialQ.trim()
                ? `${shownOrders.length} / ${orders.length} 건`
                : `${orders.length} 건`}
            </span>
          </div>
          <OrderGridOutsrc
            rows={shownOrders}
            selectedSeq={orderSeq}
            onSelect={(r) => setOrderSeq(r.VirtOrderSeq)}
            onToggleComplete={(r, z, done) => void toggleComplete(r, z, done)}
            zones={profile.zones}
            loading={loadingOrders}
            busy={busy}
          />
        </div>
        <div className={`${CARD} flex min-w-0 flex-1 flex-col overflow-hidden`}>
          <ProcGridOutsrc
            rows={procs}
            selectedSerl={procSerl}
            onSelect={(r) => setProcSerl(r.VirtProcSerl)}
            ownZone={profile.procLocSeq}
            loading={loadingProcs}
          />
        </div>
      </div>

      {/* 하단 버튼바 */}
      <div className={`${CARD} shrink-0`}>
        <div className="flex flex-wrap items-center gap-2 px-2 py-2">
          <button
            type="button"
            disabled={!canStart}
            onClick={() => void run("start")}
            className={`${BTN_BASE} ${BTN_PRIMARY_ACTION} ${TYPE.T6} h-14 w-[168px]`}
          >
            {busy ? "처리 중…" : t(action === "restart" ? PROC_ACTION_LABEL.restart : PROC_ACTION_LABEL.start)}
          </button>
          <button
            type="button"
            disabled={!canEnd}
            onClick={() => void run("end")}
            className={`${BTN_BASE} ${BTN_PRIMARY_ACTION} ${TYPE.T6} h-14 w-[168px]`}
          >
            {t(PROC_ACTION_LABEL.end)}
          </button>
          <button
            type="button"
            disabled={!canDelete}
            onClick={() => void run("delete")}
            className={`${BTN_BASE} ${TYPE.T4} h-14 px-5`}
          >
            실적삭제
          </button>
          <span className={`${HINT} ml-2`}>
            {selectedProc
              ? "선택한 공정에 적용됩니다"
              : "오른쪽 표에서 공정을 먼저 선택하세요"}
          </span>
        </div>
      </div>
    </div>
  );
}

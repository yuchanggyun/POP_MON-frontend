// app/(protected)/pop/work-entry/_components/MultiWorkModal.tsx
// 멀티작업관리 팝업 (PgmSeq 2003759) — 스펙: popup_2003759.md
// 드릴다운(작업구역→생산계획→공정→작업자) → 조합 생성 → 시작/중단/종료/수정/삭제

"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchMultiList,
  fetchMultiProdPlans,
  fetchMultiProcs,
  postMultiAction,
  type MultiRowPayload,
  type RawRow,
  type WriteResult,
} from "../_lib/api";
import type { ZoneRow, WorkerPairRow } from "../_lib/types";
import { ERP_COLORS } from "../_lib/colors";
import { defaultDateRange, formatYmd, formatQty } from "../_lib/constants";
import { useT } from "../_lib/terms";

const HEADER =
  "sticky top-0 z-10 border border-[#aab4c0] bg-[#dce7f3] px-1 py-1 text-center text-[11px] font-bold text-[#1b2430]";
const TD = "border border-[#c3c9d1] px-1 py-1 text-center text-[12px]";
const BTN =
  "border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-2 text-[13px] font-bold text-[#1b2430] hover:to-[#cfd6de] active:translate-y-px disabled:opacity-50";

/** MultiWorkEndYN → 상태 텍스트/색 (Lua 실측: 0 진행중 / 1 종료 / 2 중단) */
function statusOf(endYn: string | number | null | undefined): {
  text: string;
  bg: string;
} {
  const v = String(endYn ?? "0");
  if (v === "1") return { text: "종료", bg: "#DBEEF3" };
  if (v === "2") return { text: "중단", bg: "#FFDEE7" };
  return { text: "진행중", bg: "#74E993" };
}

interface PendingRow {
  tempId: number;
  prodPlanSeq: number;
  prodPlanNo: string;
  modelName: string;
  serialNo: string;
  poPProcSeq: number;
  procTypeSeq: number;
  procTypeName: string;
  procSeq: number;
  procName: string;
  empSeq: number;
  empSerl: number;
  deptSeq: number;
  empName: string;
}

export function MultiWorkModal({
  factUnit,
  zones,
  workerPairs,
  apiBase,
  onClose,
  showMessage,
  confirm,
}: {
  factUnit: number;
  zones: ZoneRow[];
  workerPairs: WorkerPairRow[];
  apiBase: string | null;
  onClose: () => void;
  showMessage: (msg: string, title?: string) => void;
  confirm: (msg: string, onYes: () => void) => void;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const [{ startDate, endDate }] = useState(() => defaultDateRange(factUnit));
  const [zoneSeq, setZoneSeq] = useState<number | null>(null);
  const [planSeq, setPlanSeq] = useState<number | null>(null);
  const [procSel, setProcSel] = useState<Set<string>>(new Set());
  const [workerSeq, setWorkerSeq] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [pendingSel, setPendingSel] = useState<Set<number>>(new Set());
  const [groupSel, setGroupSel] = useState<Set<string>>(new Set()); // "seq-serl"
  const [empNameFilter, setEmpNameFilter] = useState("");
  const [runOnly, setRunOnly] = useState(false);
  const [qtyEdit, setQtyEdit] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const workers = useMemo(() => {
    const flat: { empSeq: number; deptSeq: number; empName: string }[] = [];
    const seen = new Set<number>();
    for (const p of workerPairs) {
      for (const side of ["Left", "Right"] as const) {
        const seq = p[`${side}EmpSeq`];
        if (seq != null && !seen.has(seq)) {
          seen.add(seq);
          flat.push({
            empSeq: seq,
            deptSeq: p[`${side}DeptSeq`] ?? 0,
            empName: p[`${side}EmpName`] ?? "",
          });
        }
      }
    }
    return flat;
  }, [workerPairs]);

  const plansQ = useQuery({
    queryKey: ["popMultiPlans", factUnit, zoneSeq, apiBase],
    queryFn: () =>
      fetchMultiProdPlans(
        { factUnit, procLocSeq: zoneSeq as number, startDate, endDate },
        apiBase,
      ),
    enabled: zoneSeq != null,
    refetchOnWindowFocus: false,
  });
  const procsQ = useQuery({
    queryKey: ["popMultiProcs", factUnit, zoneSeq, planSeq, apiBase],
    queryFn: () =>
      fetchMultiProcs(
        { factUnit, procLocSeq: zoneSeq as number, prodPlanSeq: planSeq as number },
        apiBase,
      ),
    enabled: zoneSeq != null && planSeq != null,
    refetchOnWindowFocus: false,
  });
  const listQ = useQuery({
    queryKey: ["popMultiList", factUnit, empNameFilter, runOnly, apiBase],
    queryFn: () =>
      fetchMultiList({ factUnit, empName: empNameFilter, runOnly }, apiBase),
    refetchOnWindowFocus: false,
  });

  const list = (listQ.data ?? []) as RawRow[];
  const plans = (plansQ.data ?? []) as RawRow[];
  const procs = (procsQ.data ?? []) as RawRow[];

  const refreshList = () => {
    void queryClient.invalidateQueries({ queryKey: ["popMultiList"] });
  };

  /** btnadd — 클라이언트 조합 생성 (원화면 m16, 작업자 1명 규칙) */
  const addPending = () => {
    const plan = plans.find((p) => Number(p.ProdPlanSeq) === planSeq);
    const checkedProcs = procs.filter((p) =>
      procSel.has(`${p.ProcTypeSeq}-${p.ProcSeq}`),
    );
    if (!plan || checkedProcs.length === 0) {
      showMessage("공정을 선택하여 주시기 바랍니다.");
      return;
    }
    if (workerSeq == null) {
      showMessage("작업자를 선택해주세요.");
      return;
    }
    const worker = workers.find((w) => w.empSeq === workerSeq);
    if (!worker) return;
    const existingEmp = pending[0]?.empSeq;
    if (existingEmp != null && existingEmp !== worker.empSeq) {
      showMessage("이미 등록된 작업자와 다른 작업자는 추가할 수 없습니다.");
      return;
    }
    setPending((prev) => [
      ...prev,
      ...checkedProcs
        .filter(
          (p) =>
            !prev.some(
              (x) =>
                x.prodPlanSeq === Number(plan.ProdPlanSeq) &&
                x.procTypeSeq === Number(p.ProcTypeSeq) &&
                x.procSeq === Number(p.ProcSeq),
            ),
        )
        .map((p, i) => ({
          tempId: Date.now() + i,
          prodPlanSeq: Number(plan.ProdPlanSeq),
          prodPlanNo: String(plan.ProdPlanNo ?? ""),
          modelName: String(plan.ModelName ?? ""),
          serialNo: String(plan.SerialNo ?? ""),
          poPProcSeq: Number(p.PoPProcSeq),
          procTypeSeq: Number(p.ProcTypeSeq),
          procTypeName: String(p.ProcTypeName ?? ""),
          procSeq: Number(p.ProcSeq),
          procName: String(p.ProcName ?? ""),
          empSeq: worker.empSeq,
          empSerl: 0,
          deptSeq: worker.deptSeq,
          empName: worker.empName,
        })),
    ]);
    setProcSel(new Set());
  };

  const runAction = async (
    title: string,
    exec: () => Promise<WriteResult>,
    after?: () => void,
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await exec();
      const errs = result.rows
        .filter((r) => Number(r.Status ?? 0) !== 0)
        .map((r) => r.Result ?? "")
        .filter(Boolean);
      if (!result.ok || errs.length) {
        showMessage(errs.join("\n") || "처리에 실패했습니다.", title);
      } else {
        after?.();
      }
      refreshList();
    } catch (err) {
      showMessage(err instanceof Error ? err.message : "요청 실패", title);
    } finally {
      setBusy(false);
    }
  };

  const onStart = () => {
    const rows = pending.filter((p) => pendingSel.has(p.tempId));
    if (rows.length === 0) {
      showMessage("선택된 멀티작업이 없습니다.");
      return;
    }
    const payload: MultiRowPayload[] = rows.map((r) => ({
      factUnit,
      empSeq: r.empSeq,
      deptSeq: r.deptSeq,
      empName: r.empName,
      prodPlanSeq: r.prodPlanSeq,
      poPProcSeq: r.poPProcSeq,
      procTypeSeq: r.procTypeSeq,
      procSeq: r.procSeq,
      procName: r.procName,
    }));
    void runAction("멀티작업 시작", () => postMultiAction({ action: "start", rows: payload }, apiBase), () => {
      setPending((prev) => prev.filter((p) => !pendingSel.has(p.tempId)));
      setPendingSel(new Set());
    });
  };

  const selectedGroupRows = list.filter((r) =>
    groupSel.has(`${r.MultiWorkSeq}-${r.MultiWorkSerl}`),
  );

  const toPayload = (r: RawRow): MultiRowPayload => ({
    factUnit: Number(r.FactUnit ?? factUnit),
    multiWorkSeq: Number(r.MultiWorkSeq ?? 0),
    multiWorkSerl: Number(r.MultiWorkSerl ?? 0),
    workSeq: Number(r.WorkSeq ?? 0),
    workSerl: Number(r.WorkSerl ?? 0),
    empSeq: Number(r.EmpSeq ?? 0),
    empSerl: Number(r.EmpSerl ?? 0),
    prodPlanSeq: Number(r.ProdPlanSeq ?? 0),
    poPProcSeq: Number(r.PoPProcSeq ?? 0),
    procTypeSeq: Number(r.ProcTypeSeq ?? 0),
    procSeq: Number(r.ProcSeq ?? 0),
    procName: String(r.ProcName ?? ""),
    actualQty: currentQty(r),
  });

  const currentQty = (r: RawRow): number => {
    const key = rowKey(r);
    const v = qtyEdit[key];
    const n = v != null ? Number(v) : Number(r.ActualQty ?? 0);
    return Number.isFinite(n) ? n : 0;
  };

  const rowKey = (r: RawRow) =>
    `${r.MultiWorkSeq}-${r.MultiWorkSerl}-${r.WorkSeq}-${r.WorkSerl}-${r.EmpSerl}`;

  /** 잔량 검증 (계획 − 완성) — 종료/수정=행별, 중단=계획별 합산 (원화면 m19/m24/m27) */
  const validateQty = (rows: RawRow[], mode: "each" | "sum"): boolean => {
    if (mode === "each") {
      for (const r of rows) {
        const remain = Number(r.PlannedQty ?? 0) - Number(r.CompletedQty ?? 0);
        const input = currentQty(r);
        if (input < 0) {
          showMessage(`실적수량은 0 이상 입력해야 합니다.\n작업자: ${String(r.EmpName ?? "")}, 실적: ${input}`);
          return false;
        }
        if (input > remain) {
          showMessage(
            `실적수량 초과!\n생산계획: ${String(r.ProdPlanNo ?? "")}\n계획: ${Number(r.PlannedQty ?? 0)}개, 완성: ${Number(r.CompletedQty ?? 0)}개\n남은수량: ${remain}개, 입력: ${input}개\n작업자: ${String(r.EmpName ?? "")}`,
          );
          return false;
        }
      }
      return true;
    }
    const byPlan = new Map<number, { sum: number; row: RawRow }>();
    for (const r of rows) {
      const k = Number(r.ProdPlanSeq ?? 0);
      const cur = byPlan.get(k) ?? { sum: 0, row: r };
      cur.sum += currentQty(r);
      byPlan.set(k, cur);
    }
    for (const [, { sum, row }] of byPlan) {
      const remain = Number(row.PlannedQty ?? 0) - Number(row.CompletedQty ?? 0);
      if (sum > remain) {
        showMessage(
          `실적수량 초과!\n생산계획: ${String(row.ProdPlanNo ?? "")}\n계획: ${Number(row.PlannedQty ?? 0)}개, 완성: ${Number(row.CompletedQty ?? 0)}개\n남은수량: ${remain}개, 전체입력: ${sum}개`,
        );
        return false;
      }
    }
    return true;
  };

  const requireGroup = (): RawRow[] | null => {
    if (selectedGroupRows.length === 0) {
      showMessage("선택된 멀티작업이 없습니다.");
      return null;
    }
    return selectedGroupRows;
  };

  const onStop = () => {
    const rows = requireGroup();
    if (!rows) return;
    if (rows.some((r) => String(r.MultiWorkEndYN ?? "0") === "2")) {
      showMessage("중단된 멀티작업입니다.");
      return;
    }
    if (rows.some((r) => String(r.MultiWorkEndYN ?? "0") === "1")) {
      showMessage("이미 종료된 멀티작업입니다.");
      return;
    }
    if (!validateQty(rows, "sum")) return;
    void runAction("멀티작업 중단", () =>
      postMultiAction({ action: "stop", rows: rows.map(toPayload) }, apiBase),
    );
  };

  const onEnd = () => {
    const rows = requireGroup();
    if (!rows) return;
    if (rows.some((r) => String(r.MultiWorkEndYN ?? "0") === "1")) {
      showMessage("이미 종료된 멀티작업입니다.");
      return;
    }
    if (!validateQty(rows, "each")) return;
    void runAction("멀티작업 종료", () =>
      postMultiAction({ action: "end", rows: rows.map(toPayload) }, apiBase),
    );
  };

  const onQtyUpdate = () => {
    const rows = requireGroup();
    if (!rows) return;
    if (rows.some((r) => String(r.MultiWorkEndYN ?? "0") !== "1")) {
      showMessage("진행 또는 중단된 작업은 실적수량을 수정할 수 없습니다.");
      return;
    }
    if (!validateQty(rows, "each")) return;
    void runAction("실적수량 수정", () =>
      postMultiAction({ action: "qtyUpdate", rows: rows.map(toPayload) }, apiBase),
    );
  };

  const onDelete = () => {
    const rows = requireGroup();
    if (!rows) return;
    confirm(
      `선택한 멀티작업 그룹(${new Set(rows.map((r) => r.MultiWorkSeq)).size}건)을 삭제하시겠습니까?\n(실적/작업일지가 물리 삭제됩니다)`,
      () =>
        void runAction("멀티작업 삭제", () =>
          postMultiAction({ action: "delete", rows: rows.map(toPayload) }, apiBase),
        ),
    );
  };

  const toggleGroup = (r: RawRow) => {
    const key = `${r.MultiWorkSeq}-${r.MultiWorkSerl}`;
    setGroupSel((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const panel = "flex min-h-0 flex-1 flex-col border border-[#b6bcc4] bg-white";
  const panelTitle =
    "shrink-0 border-b border-[#d7dbe0] bg-[#fbfcfd] px-2 py-1 text-[12px] font-bold text-[#1b2430]";

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
      <div className="flex h-[92vh] w-[96vw] max-w-[1700px] flex-col border border-[#8d949e] bg-[#f5f5f7] shadow-2xl">
        <div className="flex shrink-0 items-center border-b border-[#c9ced5] bg-[#2e4a6b] px-3 py-1.5">
          <h3 className="text-[14px] font-bold text-white">{t("POP 멀티작업관리")}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="ml-auto h-[24px] w-[30px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] text-[12px] font-bold hover:to-[#cfd6de]"
          >
            ✕
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-1.5 p-1.5">
          {/* Row 0: 드릴다운 4패널 */}
          <div className="flex h-[30%] min-h-0 gap-1.5">
            <div className={`${panel} w-[210px] shrink-0`}>
              <p className={panelTitle}>{t("작업구역")}</p>
              <div className="min-h-0 flex-1 overflow-auto">
                {zones.map((z) => (
                  <button
                    key={z.ProcLocSeq}
                    type="button"
                    onClick={() => {
                      setZoneSeq(z.ProcLocSeq);
                      setPlanSeq(null);
                      setProcSel(new Set());
                    }}
                    className="block w-full border-b border-[#e2e6ea] px-2 py-2 text-left text-[13px] font-bold"
                    style={{
                      backgroundColor:
                        zoneSeq === z.ProcLocSeq ? ERP_COLORS.selected : ERP_COLORS.cellDefault,
                    }}
                  >
                    {z.ProcLocName}
                  </button>
                ))}
              </div>
            </div>
            <div className={`${panel} w-[24%]`}>
              <p className={panelTitle}>{t("생산계획")}</p>
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full border-collapse whitespace-nowrap">
                  <thead>
                    <tr>
                      <th className={HEADER}>{t("생산계획번호")}</th>
                      <th className={HEADER}>{t("제품명")}</th>
                      <th className={HEADER}>{t("계획")}</th>
                      <th className={HEADER}>{t("상태")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plans.map((p) => {
                      const selected = Number(p.ProdPlanSeq) === planSeq;
                      const bg = selected ? ERP_COLORS.selectedProc : ERP_COLORS.cellDefault;
                      return (
                        <tr
                          key={String(p.ProdPlanSeq)}
                          className="cursor-pointer"
                          onClick={() => {
                            setPlanSeq(Number(p.ProdPlanSeq));
                            setProcSel(new Set());
                          }}
                        >
                          <td className={TD} style={{ backgroundColor: bg }}>{String(p.ProdPlanNo ?? "")}</td>
                          <td className={TD} style={{ backgroundColor: bg }}>{String(p.ModelName ?? "")}</td>
                          <td className={TD} style={{ backgroundColor: bg }}>{formatQty(Number(p.PlannedQty ?? 0))}</td>
                          <td className={TD} style={{ backgroundColor: bg }}>{String(p.WorkStatusName ?? "")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className={`${panel} min-w-0 flex-1`}>
              <p className={panelTitle}>{t("공정선택 (다중 체크)")}</p>
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full border-collapse whitespace-nowrap">
                  <thead>
                    <tr>
                      <th className={HEADER} style={{ width: 30 }} />
                      <th className={HEADER}>{t("공정흐름")}</th>
                      <th className={HEADER}>{t("공정")}</th>
                      <th className={HEADER}>{t("상태")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {procs.map((p) => {
                      const key = `${p.ProcTypeSeq}-${p.ProcSeq}`;
                      const checked = procSel.has(key);
                      const bg = checked ? ERP_COLORS.selected : ERP_COLORS.cellDefault;
                      return (
                        <tr
                          key={key}
                          className="cursor-pointer"
                          onClick={() =>
                            setProcSel((prev) => {
                              const next = new Set(prev);
                              if (next.has(key)) next.delete(key);
                              else next.add(key);
                              return next;
                            })
                          }
                        >
                          <td className={TD} style={{ backgroundColor: bg }}>
                            <input type="checkbox" readOnly checked={checked} className="pointer-events-none" />
                          </td>
                          <td className={`${TD} text-left`} style={{ backgroundColor: bg }}>{String(p.ProcTypeName ?? "")}</td>
                          <td className={`${TD} text-left`} style={{ backgroundColor: bg }}>{String(p.ProcName ?? "")}</td>
                          <td className={TD} style={{ backgroundColor: bg }}>{String(p.WorkStatusName ?? "")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className={`${panel} w-[200px] shrink-0`}>
              <p className={panelTitle}>{t("작업자 (1명 선택)")}</p>
              <div className="min-h-0 flex-1 overflow-auto">
                {workers.map((w) => (
                  <button
                    key={w.empSeq}
                    type="button"
                    onClick={() => setWorkerSeq(w.empSeq === workerSeq ? null : w.empSeq)}
                    className="block w-full border-b border-[#e2e6ea] px-2 py-1.5 text-left text-[13px] font-bold"
                    style={{
                      backgroundColor: workerSeq === w.empSeq ? ERP_COLORS.selected : ERP_COLORS.cellDefault,
                    }}
                  >
                    {w.empName}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 1: 조합 버튼 + 검색바 */}
          <div className="flex shrink-0 items-center gap-3 border border-[#b6bcc4] bg-white px-2 py-1.5">
            <button type="button" className={`${BTN} h-[34px]`} onClick={addPending}>
              ▼ {t("멀티작업 추가(만들기)")}
            </button>
            <button
              type="button"
              className={`${BTN} h-[34px]`}
              onClick={() => {
                if (pendingSel.size === 0) {
                  showMessage("삭제할 행을 선택해주세요.");
                  return;
                }
                setPending((prev) => prev.filter((p) => !pendingSel.has(p.tempId)));
                setPendingSel(new Set());
              }}
            >
              ▲ {t("미저장 행 삭제")}
            </button>
            <span className="ml-4 text-[13px] font-bold text-[#333c48]">{t("작업자")}</span>
            <input
              className="h-[26px] w-[110px] border border-[#9aa3ae] bg-white px-1.5 text-[13px] outline-none"
              value={empNameFilter}
              onChange={(e) => setEmpNameFilter(e.target.value)}
            />
            <label className="flex items-center gap-1 text-[13px] font-bold">
              <input type="checkbox" checked={runOnly} onChange={(e) => setRunOnly(e.target.checked)} />
              {t("진행중인 작업만")}
            </label>
            <button type="button" className={`${BTN} h-[30px]`} onClick={refreshList}>
              🔍 조회
            </button>
            {listQ.isFetching ? <span className="text-[12px] text-[#8a93a0]">조회 중…</span> : null}
          </div>

          {/* Row 2: 멀티작업 그리드 + 버튼 스택 */}
          <div className="flex min-h-0 flex-1 gap-1.5">
            <div className="min-h-0 min-w-0 flex-1 overflow-auto border border-[#b6bcc4] bg-white">
              <table className="w-full border-collapse whitespace-nowrap">
                <thead>
                  <tr>
                    {["", "그룹", "진행상태", "생산계획번호", "제품명", "제작Lot", "공정흐름명", "공정명", "작업자", "작업일자", "시작", "종료", "총작업", "계획", "실적수량", "완성"].map((h, i) => (
                      <th key={i} className={HEADER}>{t(h)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pending.map((p) => {
                    const checked = pendingSel.has(p.tempId);
                    const bg = checked ? ERP_COLORS.selected : "#FFFF99"; // 신규행 노랑
                    return (
                      <tr
                        key={p.tempId}
                        className="cursor-pointer"
                        onClick={() =>
                          setPendingSel((prev) => {
                            const next = new Set(prev);
                            if (next.has(p.tempId)) next.delete(p.tempId);
                            else next.add(p.tempId);
                            return next;
                          })
                        }
                      >
                        <td className={TD} style={{ backgroundColor: bg }}>
                          <input type="checkbox" readOnly checked={checked} className="pointer-events-none" />
                        </td>
                        <td className={TD} style={{ backgroundColor: bg }}>신규</td>
                        <td className={TD} style={{ backgroundColor: bg }}>미시작</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{p.prodPlanNo}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{p.modelName}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{p.serialNo}</td>
                        <td className={`${TD} text-left`} style={{ backgroundColor: bg }}>{p.procTypeName}</td>
                        <td className={`${TD} text-left`} style={{ backgroundColor: bg }}>{p.procName}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{p.empName}</td>
                        <td className={TD} style={{ backgroundColor: bg }} colSpan={7} />
                      </tr>
                    );
                  })}
                  {list.map((r) => {
                    const gKey = `${r.MultiWorkSeq}-${r.MultiWorkSerl}`;
                    const checked = groupSel.has(gKey);
                    const st = statusOf(r.MultiWorkEndYN as string);
                    const bg = checked ? ERP_COLORS.selected : st.bg;
                    const running = String(r.MultiWorkEndYN ?? "0") === "0";
                    const key = rowKey(r);
                    return (
                      <tr key={key} className="cursor-pointer" onClick={() => toggleGroup(r)}>
                        <td className={TD} style={{ backgroundColor: bg }}>
                          <input type="checkbox" readOnly checked={checked} className="pointer-events-none" />
                        </td>
                        <td className={TD} style={{ backgroundColor: bg }}>{String(r.MultiWorkSeq ?? "")}</td>
                        <td className={`${TD} font-bold`} style={{ backgroundColor: bg }}>{t(st.text)}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{String(r.ProdPlanNo ?? "")}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{String(r.ModelName ?? "")}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{String(r.SerialNo ?? "")}</td>
                        <td className={`${TD} text-left`} style={{ backgroundColor: bg }}>{String(r.ProcTypeName ?? "")}</td>
                        <td className={`${TD} text-left`} style={{ backgroundColor: bg }}>{String(r.ProcName ?? "")}</td>
                        <td className={`${TD} font-bold`} style={{ backgroundColor: bg }}>{String(r.EmpName ?? "")}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{formatYmd(String(r.WorkingDate ?? ""))}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{String(r.WorkingHourFr ?? "").trim()}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{String(r.WorkingHourTo ?? "").trim()}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{String(r.TotWorkTime ?? "").trim()}</td>
                        <td className={TD} style={{ backgroundColor: bg }}>{formatQty(Number(r.PlannedQty ?? 0))}</td>
                        <td className={`${TD} p-0`} style={{ backgroundColor: running ? "#FFFFFF" : bg }} onClick={(e) => e.stopPropagation()}>
                          <input
                            type="number"
                            min={0}
                            className="h-full w-[64px] bg-transparent px-1 py-1 text-center text-[12px] font-bold outline-none focus:bg-[#fffbe6]"
                            value={qtyEdit[key] ?? String(Number(r.ActualQty ?? 0))}
                            onChange={(e) => setQtyEdit((prev) => ({ ...prev, [key]: e.target.value }))}
                            aria-label="실적수량"
                          />
                        </td>
                        <td className={TD} style={{ backgroundColor: bg }}>{formatQty(Number(r.CompletedQty ?? 0))}</td>
                      </tr>
                    );
                  })}
                  {pending.length === 0 && list.length === 0 && !listQ.isLoading ? (
                    <tr>
                      <td colSpan={16} className="p-4 text-center text-[12px] text-[#8a93a0]">
                        {t("멀티작업 없음")}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="flex w-[130px] shrink-0 flex-col gap-1.5">
              <button type="button" className={`${BTN} h-[46px]`} disabled={busy} onClick={onStart}>▶ {t("시작")}</button>
              <button type="button" className={`${BTN} h-[46px]`} disabled={busy} onClick={onStop}>❚❚ {t("중단")}</button>
              <button type="button" className={`${BTN} h-[46px]`} disabled={busy} onClick={onEnd}>■ {t("종료")}</button>
              <button type="button" className={`${BTN} h-[46px] text-[12px]`} disabled={busy} onClick={onQtyUpdate}>🖋 {t("수정(실적수량)")}</button>
              <button type="button" className={`${BTN} h-[46px] text-[12px]`} disabled={busy} onClick={onDelete}>✄ {t("삭제(그룹삭제)")}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

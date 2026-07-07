// app/(protected)/pop/work-entry/_components/dialogs.tsx
// 쓰기 다이얼로그 3종: 공정이상입력(2003747) / 일자시간수정(2003750) / 비가동입력(2003806)
// 스펙: popup_2003747.md / popup_2003750.md / popup_2003806.md

"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchProcErrorHistory,
  fetchWorkerInfo,
  fetchDownTimeInit,
  postProcError,
  postProcErrorCancel,
  postWorkerTime,
  postDownTime,
  type ProcContextPayload,
  type WorkerKeyPayload,
  type WriteResult,
  type RawRow,
} from "../_lib/api";
import type { ProcRow, ProcWorkerRow } from "../_lib/types";
import { calcTotalWorkingHour, parseHm } from "../_lib/time";
import { useT } from "../_lib/terms";
import { formatYmd } from "../_lib/constants";

const LABEL = "shrink-0 text-[13px] font-bold text-[#333c48]";
const INPUT =
  "h-[30px] border border-[#9aa3ae] bg-white px-1.5 text-[14px] outline-none disabled:bg-[#e8eaee]";
const BTN =
  "border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-3 text-[15px] font-bold text-[#1b2430] hover:to-[#cfd6de] active:translate-y-px disabled:opacity-50";

function DialogFrame({
  title,
  children,
  onClose,
  widthClass = "w-[680px]",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  widthClass?: string;
}) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
      <div className={`${widthClass} max-h-[90vh] overflow-auto border border-[#8d949e] bg-[#f5f5f7] shadow-2xl`}>
        <div className="flex items-center border-b border-[#c9ced5] bg-[#2e4a6b] px-3 py-1.5">
          <h3 className="text-[14px] font-bold text-white">{t(title)}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="ml-auto h-[24px] w-[30px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] text-[12px] font-bold hover:to-[#cfd6de]"
          >
            ✕
          </button>
        </div>
        <div className="p-3">{children}</div>
      </div>
    </div>
  );
}

function toProcPayload(proc: ProcRow): ProcContextPayload {
  return {
    factUnit: proc.FactUnit,
    prodPlanSeq: proc.ProdPlanSeq,
    poPProcSeq: proc.PoPProcSeq,
    procTypeSeq: proc.ProcTypeSeq,
    procSeq: proc.ProcSeq,
    procName: proc.ProcName ?? "",
    workSeq: proc.WorkSeq ?? 0,
  };
}

function workerKeys(w: ProcWorkerRow): WorkerKeyPayload {
  return {
    workSeq: w.WorkSeq,
    workSerl: w.WorkSerl,
    empSeq: w.EmpSeq,
    empSerl: w.EmpSerl,
  };
}

/** StopType 코드 — _TDAUMinor MajorSeq=2000293 실측 (해제 2000293004는 모바일 전용 제외) */
const STOP_TYPES = [
  { code: 2000293001, name: "설계/품질결함" },
  { code: 2000293002, name: "결품" },
  { code: 2000293003, name: "기타" },
];

/** 공정이상입력 (PgmSeq 2003747) */
export function ProcErrorModal({
  proc,
  workers,
  apiBase,
  onDone,
  onClose,
  showMessage,
}: {
  proc: ProcRow;
  workers: ProcWorkerRow[];
  apiBase: string | null;
  onDone: () => void;
  onClose: () => void;
  showMessage: (msg: string, title?: string) => void;
}) {
  const t = useT();
  const [stopType, setStopType] = useState<number | null>(null);
  const [stopRemark, setStopRemark] = useState("");
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);

  // 이미 공정이상 진행중이면 입력 잠금 + 해제만 (원화면 PEJumpIn 규칙)
  const inError = workers.some((w) => (w.ProcErrorState ?? "").trim() !== "");

  const historyQ = useQuery({
    queryKey: ["popProcErrorHistory", workers[0] ? workerKeys(workers[0]) : null, apiBase],
    queryFn: () => fetchProcErrorHistory(workerKeys(workers[0]), apiBase),
    enabled: workers.length > 0,
    refetchOnWindowFocus: false,
  });

  const run = async (exec: () => Promise<WriteResult>, successMsg: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await exec();
      const errs = result.rows
        .filter((r) => Number(r.Status ?? 0) !== 0)
        .map((r) => r.Result ?? "")
        .filter(Boolean);
      if (!result.ok || errs.length) {
        showMessage(errs.join("\n") || "저장에 실패했습니다.", "공정이상");
      } else {
        showMessage(successMsg, "공정이상");
        onDone();
        onClose();
      }
    } catch (err) {
      showMessage(err instanceof Error ? err.message : "요청 실패", "공정이상");
    } finally {
      setBusy(false);
    }
  };

  const save = (withWorkStop: boolean) => {
    if (!stopType) {
      showMessage("공정이상사유를 선택해주세요.");
      return;
    }
    void run(
      () =>
        postProcError(
          {
            proc: toProcPayload(proc),
            workers: workers.map(workerKeys),
            stopType,
            stopRemark,
            remark,
            withWorkStop,
          },
          apiBase,
        ),
      "공정이상이 등록되었습니다.",
    );
  };

  const cancel = () =>
    void run(
      () =>
        postProcErrorCancel(
          { proc: toProcPayload(proc), workers: workers.map(workerKeys) },
          apiBase,
        ),
      "공정이상이 해제되었습니다.",
    );

  const history = (historyQ.data ?? []) as RawRow[];
  const hCell = "border border-[#c3c9d1] px-1.5 py-1 text-[11px]";

  return (
    <DialogFrame title="POP 공정이상입력" onClose={onClose} widthClass="w-[880px]">
      <div className="flex flex-col gap-3">
        <section>
          <p className="mb-1 text-[13px] font-bold text-[#333c48]">
            {t("공정이상 발생/처리 이력")}
          </p>
          <div className="max-h-[180px] overflow-auto border border-[#b6bcc4] bg-white">
            <table className="w-full border-collapse whitespace-nowrap">
              <thead>
                <tr>
                  {["작업자", "공정흐름명", "공정명", "발생일", "발생시간", "처리일", "처리시간", "발생사유", "비고"].map((h) => (
                    <th key={h} className="sticky top-0 border border-[#aab4c0] bg-[#dce7f3] px-1.5 py-1 text-[12px] font-bold">
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((r, i) => {
                  // 처리완료(ClosedDate 有) 행 어두운 배경 (원화면 관례)
                  const closed = Boolean((r.ClosedDate as string | null)?.toString().trim());
                  const style = closed
                    ? { backgroundColor: "#7187EA", color: "#FFFFFF" }
                    : undefined;
                  return (
                    <tr key={i} style={style}>
                      <td className={hCell}>{String(r.EmpName ?? "")}</td>
                      <td className={hCell}>{String(r.ProcTypeName ?? "")}</td>
                      <td className={hCell}>{String(r.ProcName ?? "")}</td>
                      <td className={hCell}>{formatYmd(String(r.StopDate ?? ""))}</td>
                      <td className={hCell}>{String(r.StopTime ?? "")}</td>
                      <td className={hCell}>{formatYmd(String(r.ClosedDate ?? ""))}</td>
                      <td className={hCell}>{String(r.ClosedTime ?? "")}</td>
                      <td className={hCell}>{String(r.StopRemark ?? "")}</td>
                      <td className={hCell}>{String(r.Remark ?? "")}</td>
                    </tr>
                  );
                })}
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-3 text-center text-[12px] text-[#8a93a0]">
                      이력 없음
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        {inError ? (
          <p className="whitespace-pre-line border border-[#f0c0c9] bg-[#fdf1f3] p-2 text-[13px] font-bold text-[#c0264b]">
            {"공정이상이 발생된 건입니다.\n현재 유관부서에서 처리중입니다."}
          </p>
        ) : null}

        <section className="flex items-center gap-5">
          <span className={LABEL}>{t("공정이상사유")}</span>
          {STOP_TYPES.map((t) => (
            <label key={t.code} className="flex items-center gap-1.5 text-[16px] font-bold">
              <input
                type="radio"
                name="stopType"
                disabled={inError}
                checked={stopType === t.code}
                onChange={() => setStopType(t.code)}
              />
              {t.name}
            </label>
          ))}
        </section>

        <section className="flex items-center gap-2">
          <span className={`${LABEL} w-[110px]`}>{t("공정이상발생사유")}</span>
          <input
            className={`${INPUT} flex-1`}
            disabled={inError}
            value={stopRemark}
            onChange={(e) => setStopRemark(e.target.value)}
          />
        </section>
        <section className="flex items-center gap-2">
          <span className={`${LABEL} w-[110px]`}>비고</span>
          <input
            className={`${INPUT} flex-1`}
            disabled={inError}
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
          />
        </section>

        <section className="flex justify-center gap-3 pt-1">
          <button type="button" className={`${BTN} h-[52px]`} disabled={inError || busy} onClick={() => save(true)}>
            {t("작업중단 및 공정이상발생")}
          </button>
          <button type="button" className={`${BTN} h-[52px]`} disabled={inError || busy} onClick={() => save(false)}>
            {t("공정이상만 발생")}
          </button>
          <button type="button" className={`${BTN} h-[52px] w-[100px]`} disabled={!inError || busy} onClick={cancel}>
            해제
          </button>
        </section>
      </div>
    </DialogFrame>
  );
}

/** 일자시간수정 (PgmSeq 2003750) — SS5 행 더블클릭 */
export function TimeEditModal({
  proc,
  worker,
  apiBase,
  onDone,
  onClose,
  showMessage,
}: {
  proc: ProcRow;
  worker: ProcWorkerRow;
  apiBase: string | null;
  onDone: () => void;
  onClose: () => void;
  showMessage: (msg: string, title?: string) => void;
}) {
  const t = useT();
  const infoQ = useQuery({
    queryKey: ["popWorkerInfo", workerKeys(worker), apiBase],
    queryFn: () => fetchWorkerInfo(workerKeys(worker), apiBase),
    refetchOnWindowFocus: false,
  });
  const info = (infoQ.data?.[0] ?? {}) as RawRow;

  const [hourFr, setHourFr] = useState("");
  const [hourTo, setHourTo] = useState("");
  const [actualQty, setActualQty] = useState("0");
  const [workingIssue, setWorkingIssue] = useState("");
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (infoQ.data && !loaded) {
      setHourFr(String(info.WorkingHourFr ?? "").trim());
      setHourTo(String(info.WorkingHourTo ?? "").trim());
      setActualQty(String(info.ActualQty ?? 0));
      setWorkingIssue(String(info.WorkingIssue ?? ""));
      setRemark(String(info.Remark ?? ""));
      setLoaded(true);
    }
  }, [infoQ.data, loaded, info]);

  // 원본 종료시간 빈값(진행중 작업) → 종료시간 잠금 (원화면 JumpIn 규칙)
  const toLocked = loaded && String(info.WorkingHourTo ?? "").trim() === "";
  const total = calcTotalWorkingHour(hourFr, toLocked ? "" : hourTo);

  const save = () => {
    if (!parseHm(hourFr)) {
      showMessage("작업시작시간을(를) 확인하세요");
      return;
    }
    if (!toLocked && hourTo.trim()) {
      const t = parseHm(hourTo);
      if (!t) {
        showMessage("작업종료시간을(를) 확인하세요");
        return;
      }
      const f = parseHm(hourFr)!;
      if (t[0] * 60 + t[1] < f[0] * 60 + f[1]) {
        showMessage("작업 종료시간은 시작시간보다 작을 수 없습니다.");
        return;
      }
    }
    if (busy) return;
    setBusy(true);
    void (async () => {
      try {
        const result = await postWorkerTime(
          {
            proc: toProcPayload(proc),
            worker: workerKeys(worker),
            workingHourFr: normalizeHm(hourFr),
            workingHourTo: toLocked ? "" : normalizeHm(hourTo),
            totalWorkingHour: total,
            actualQty: Number(actualQty) || 0,
            workingIssue,
            remark,
          },
          apiBase,
        );
        const errs = result.rows
          .filter((r) => Number(r.Status ?? 0) !== 0)
          .map((r) => r.Result ?? "")
          .filter(Boolean);
        if (!result.ok || errs.length) {
          showMessage(errs.join("\n") || "저장에 실패했습니다.", "시간수정");
        } else {
          onDone();
          onClose();
        }
      } catch (err) {
        showMessage(err instanceof Error ? err.message : "요청 실패", "시간수정");
      } finally {
        setBusy(false);
      }
    })();
  };

  return (
    <DialogFrame title="POP 일자시간수정" onClose={onClose} widthClass="w-[560px]">
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <span className={`${LABEL} w-[90px]`}>{t("작업자")}</span>
          <input className={`${INPUT} w-[150px]`} disabled value={String(info.EmpName ?? worker.EmpName ?? "")} />
          <span className={`${LABEL} ml-3 w-[70px]`}>{t("작업일자")}</span>
          <input className={`${INPUT} w-[130px]`} disabled value={formatYmd(String(info.WorkingDate ?? worker.WorkingDate ?? ""))} />
        </div>
        <div className="flex items-center gap-2">
          <span className={`${LABEL} w-[90px]`}>{t("시작시간")}</span>
          <input className={`${INPUT} w-[90px] text-center text-[18px]`} placeholder="00:00" value={hourFr} onChange={(e) => setHourFr(e.target.value)} />
          <span className={LABEL}>~</span>
          <input className={`${INPUT} w-[90px] text-center text-[18px]`} placeholder="00:00" disabled={toLocked} value={hourTo} onChange={(e) => setHourTo(e.target.value)} />
          <span className={`${LABEL} ml-3 w-[80px]`}>{t("총투입시간")}</span>
          <input className={`${INPUT} w-[90px] text-center`} disabled value={total} />
        </div>
        <div className="flex items-center gap-2">
          <span className={`${LABEL} w-[90px]`}>{t("실적수량(AT)")}</span>
          <input type="number" min={0} className={`${INPUT} w-[110px] text-right`} value={actualQty} onChange={(e) => setActualQty(e.target.value)} />
        </div>
        <div>
          <span className={LABEL}>{t("작업내용")}</span>
          <textarea className="mt-1 w-full border border-[#9aa3ae] bg-white p-1.5 text-[13px] outline-none" rows={3} value={workingIssue} onChange={(e) => setWorkingIssue(e.target.value)} />
        </div>
        <div>
          <span className={LABEL}>비고</span>
          <textarea className="mt-1 w-full border border-[#9aa3ae] bg-white p-1.5 text-[13px] outline-none" rows={3} value={remark} onChange={(e) => setRemark(e.target.value)} />
        </div>
        <div className="flex justify-center pt-1">
          <button type="button" className={`${BTN} h-[50px] w-[160px] text-[18px]`} disabled={busy || !loaded} onClick={save}>
            {t("수정하기")}
          </button>
        </div>
      </div>
    </DialogFrame>
  );
}

function normalizeHm(v: string): string {
  const p = parseHm(v);
  return p ? `${String(p[0]).padStart(2, "0")}:${String(p[1]).padStart(2, "0")}` : "";
}

/** 비가동입력 (PgmSeq 2003806) — 자기완결, 저장 후 연속입력 */
export function DownTimeModal({
  factUnit,
  workers,
  apiBase,
  onClose,
  showMessage,
}: {
  factUnit: number;
  workers: { empSeq: number; deptSeq: number; empName: string }[];
  apiBase: string | null;
  onClose: () => void;
  showMessage: (msg: string, title?: string) => void;
}) {
  const t = useT();
  const initQ = useQuery({
    queryKey: ["popDownTimeInit", factUnit, apiBase],
    queryFn: () => fetchDownTimeInit(factUnit, apiBase),
    refetchOnWindowFocus: false,
  });
  const init = (initQ.data?.[0] ?? null) as RawRow | null;

  const [hourFr, setHourFr] = useState("");
  const [hourTo, setHourTo] = useState("");
  const [workingIssue, setWorkingIssue] = useState("");
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);

  const total = calcTotalWorkingHour(hourFr, hourTo);
  const today = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  }, []);

  const save = () => {
    if (workers.length === 0) {
      showMessage("등록할 작업자가 없습니다.");
      return;
    }
    if (!init || !Number(init.ProdPlanSeq ?? 0) || !String(init.ProdPlanNo ?? "").trim()) {
      showMessage("비가동 등록 가능한 생산계획이 없습니다.");
      return;
    }
    if (!parseHm(hourFr)) {
      showMessage("작업시작시간을(를) 확인하세요");
      return;
    }
    if (hourTo.trim()) {
      const f = parseHm(hourFr)!;
      const t = parseHm(hourTo);
      if (!t) {
        showMessage("작업종료시간을(를) 확인하세요");
        return;
      }
      if (t[0] * 60 + t[1] < f[0] * 60 + f[1]) {
        showMessage("작업 종료시간은 시작시간보다 작을 수 없습니다.");
        return;
      }
    }
    if (!workingIssue.trim()) {
      showMessage("비가동이 발생한 사유를 입력해주세요.", "비가동(생산) 입력");
      return;
    }
    if (busy) return;
    setBusy(true);
    void (async () => {
      try {
        const result = await postDownTime(
          {
            factUnit,
            poPProcSeq: Number(init.PoPProcSeq),
            prodPlanSeq: Number(init.ProdPlanSeq),
            procTypeSeq: Number(init.ProcTypeSeq),
            procSeq: Number(init.ProcSeq),
            modelSeq: Number(init.ModelSeq ?? 0),
            workingDate: today,
            workingHourFr: normalizeHm(hourFr),
            workingHourTo: hourTo.trim() ? normalizeHm(hourTo) : "",
            totalWorkingHour: total,
            workingIssue,
            remark,
            workers,
          },
          apiBase,
        );
        const errs = result.rows
          .filter((r) => Number(r.Status ?? 0) !== 0)
          .map((r) => r.Result ?? "")
          .filter(Boolean);
        if (!result.ok || errs.length) {
          showMessage(errs.join("\n") || "저장에 실패했습니다.", "비가동");
        } else {
          // 원화면: 저장 후 닫지 않고 사유/비고만 초기화 (연속 입력)
          showMessage("비가동이 등록되었습니다.", "비가동");
          setWorkingIssue("");
          setRemark("");
        }
      } catch (err) {
        showMessage(err instanceof Error ? err.message : "요청 실패", "비가동");
      } finally {
        setBusy(false);
      }
    })();
  };

  return (
    <DialogFrame title="POP 비가동입력" onClose={onClose} widthClass="w-[640px]">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={LABEL}>{t("생산사업장")}</span>
          <input className={`${INPUT} w-[90px]`} disabled value={String(init?.FactUnitName ?? "")} />
          <span className={LABEL}>{t("생산계획번호")}</span>
          <input className={`${INPUT} w-[150px]`} disabled value={String(init?.ProdPlanNo ?? "")} />
          <span className={LABEL}>{t("모델명")}</span>
          <input className={`${INPUT} w-[130px]`} disabled value={String(init?.ModelName ?? "")} />
        </div>
        <div className="flex items-center gap-2">
          <span className={`${LABEL} w-[80px]`}>{t("시작시간")}</span>
          <input className={`${INPUT} w-[90px] text-center text-[18px]`} placeholder="00:00" value={hourFr} onChange={(e) => setHourFr(e.target.value)} />
          <span className={LABEL}>~</span>
          <input className={`${INPUT} w-[90px] text-center text-[18px]`} placeholder="00:00" value={hourTo} onChange={(e) => setHourTo(e.target.value)} />
          <span className={`${LABEL} ml-3 w-[80px]`}>{t("총투입시간")}</span>
          <input className={`${INPUT} w-[90px] text-center`} disabled value={total} />
        </div>
        <div>
          <span className={LABEL}>{t("작업자")} ({workers.length}명)</span>
          <div className="mt-1 max-h-[110px] overflow-auto border border-[#b6bcc4] bg-white p-1.5 text-[13px] font-bold leading-relaxed">
            {workers.map((w) => w.empName).join(", ") || "—"}
          </div>
        </div>
        <div>
          <span className={LABEL}>{t("작업내용(비가동사유)")}</span>
          <input className={`${INPUT} mt-1 w-full`} value={workingIssue} onChange={(e) => setWorkingIssue(e.target.value)} />
        </div>
        <div>
          <span className={LABEL}>비고</span>
          <input className={`${INPUT} mt-1 w-full`} value={remark} onChange={(e) => setRemark(e.target.value)} />
        </div>
        <div className="flex justify-center pt-1">
          <button
            type="button"
            className={`${BTN} h-[50px] w-[200px] text-[17px]`}
            disabled={busy || initQ.isLoading}
            onClick={save}
          >
            {t("비가동(생산외) 등록")}
          </button>
        </div>
      </div>
    </DialogFrame>
  );
}

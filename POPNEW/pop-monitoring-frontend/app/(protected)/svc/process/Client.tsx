"use client";
// app/(protected)/svc/process/Client.tsx
// 서비스처리 (PgmSeq 2000042, FrmSIASCustProc_evdm) 입력/수정 화면.
// - 신규 입력: P1~P5 (마스터폼 + 그리드 + 저장 6체인 12SP)
// - 수정 로드: GET /api/svc/process?procSeq=N — 마스터(포트-SELECT, 원 SP isprog UPDATE 부작용
//   회피) + 그리드 5종(EXEC, DML-0 실측)을 폼/그리드로 매핑(load-map). key 리마운트로 주입.
//   탭 분배는 원화면 계약 그대로 CostType=8907001(부품비)→투입자재 / 그 외→부대비매출.

import { useCallback, useState } from "react";
import ProcessMasterForm from "./_components/ProcessMasterForm";
import { fetchProcessDetail } from "./_lib/api";
import {
  expenseRowsFromLoad,
  formFromProcessMaster,
  materialRowsFromLoad,
  passthroughFromMaster,
  qcRowsFromLoad,
  workRowsFromLoad,
  type ProcessEditInitial,
} from "./_lib/load-map";

const LABEL_CLS =
  "shrink-0 text-[11px] font-bold uppercase tracking-[0.06em] text-[#5b6b7c]";
const INPUT_CLS =
  "h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-2 text-[13px] text-[#1c2b3a] outline-none transition-colors focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15";

export default function ProcessClient({ userSeq }: { userSeq: number }) {
  const [procSeqInput, setProcSeqInput] = useState("");
  const [editData, setEditData] = useState<ProcessEditInitial | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!procSeqInput.trim()) {
      setError("처리순번(ProcSeq)을 입력해 주세요");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const d = await fetchProcessDetail(procSeqInput.trim());
      if (!d.master) {
        setError("해당 ProcSeq 의 처리 내역이 없습니다");
        return;
      }
      setEditData({
        form: formFromProcessMaster(d.master),
        passthrough: passthroughFromMaster(d.master),
        materialRows: materialRowsFromLoad(d.materials),
        expSalesRows: expenseRowsFromLoad(d.expenses, "sales"),
        expPurchaseRows: expenseRowsFromLoad(d.buys, "purchase"),
        workTimeRows: workRowsFromLoad(d.works),
        qcRows: qcRowsFromLoad(d.qcs),
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [procSeqInput]);

  const resetToNew = useCallback(() => {
    setEditData(null);
    setProcSeqInput("");
  }, []);

  return (
    <div className="min-h-screen bg-[#f4f6fa] p-4">
      <div className="mx-auto max-w-[1400px] space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-[17px] font-extrabold text-[#26324a]">서비스처리</h1>
          <span className="text-[12px] text-[#7c8b9c]">
            {loading ? "조회중…" : editData ? "수정 모드" : "신규 입력 모드"}
          </span>
        </div>

        {/* 수정 로드 — ProcSeq 단건(원 SP 계약: 처리조회 목록에서 Jump 하는 상세와 동일 경로) */}
        <div
          className="flex flex-wrap items-end gap-x-4 gap-y-2 rounded-[4px] border bg-white px-3 py-2.5"
          style={{ borderColor: "#d8e0e9" }}
        >
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>처리순번(ProcSeq)</span>
            <input
              className={`${INPUT_CLS} w-[160px]`}
              value={procSeqInput}
              placeholder="예: 38051"
              onChange={(e) => setProcSeqInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void load()}
            />
          </label>
          <button
            type="button"
            className="h-[30px] rounded-[3px] px-5 text-[13px] font-bold text-white shadow-sm transition-colors disabled:opacity-60"
            style={{ backgroundColor: "#1d2f44" }}
            onClick={() => void load()}
            disabled={loading}
          >
            수정 모드로 불러오기
          </button>
          {editData && (
            <button
              type="button"
              onClick={resetToNew}
              className="h-[30px] rounded-[3px] border border-[#c3cedb] px-3 text-[12px] text-[#5b6b7c] hover:bg-[#eef3f8]"
            >
              ← 신규 입력 모드로 전환
            </button>
          )}
          <span className="text-[11px] text-[#7c8b9c]">
            ※ 기존 처리를 불러와 수정(U)/삭제(D)합니다. 투입자재/부대비매출 탭은 재조회 시
            비용구분(부품비 여부) 기준으로 재분배됩니다(원화면 동일).
          </span>
        </div>

        {error && (
          <div className="rounded-lg border border-[#f3c1c1] bg-[#fdeaea] px-3 py-2 text-[12px] font-bold text-[#c22525]">
            {error}
          </div>
        )}

        {editData ? (
          <ProcessMasterForm
            key={`edit-${editData.form.procSeq}`}
            userSeq={userSeq}
            initial={editData}
            onDeleted={resetToNew}
          />
        ) : (
          <ProcessMasterForm key="new" userSeq={userSeq} />
        )}
      </div>
    </div>
  );
}

"use client";
// app/(protected)/pop/meta/template-apply/Client.tsx
// 재적용(Task 6 API) 프론트 — ①대상 목록 ②행 선택→미리보기 diff ③[재적용 실행] 확인→실행→결과.
// 1건씩만(일괄 버튼 없음 — 스펙 §5.4 v1). 에러 표면: 403 게이트/400 검증/409 드리프트를 구분 표시,
// 409는 "미리보기를 다시 실행하세요"를 유도(brief 지시).

import { useEffect, useState } from "react";
import { MessageDialog } from "../../work-entry/_components/MessageDialog";
import { ApiError, executeApply, fetchPreview, fetchTargets } from "./_lib/api";
import { TargetsTable, targetKey } from "./_components/TargetsTable";
import { DiffTable } from "./_components/DiffTable";
import { ConfirmApplyDialog } from "./_components/ConfirmApplyDialog";
import { summaryCounts, type ApplyPreview, type ApplyResult, type ApplyTargetEntry } from "./behaviors";

const DIALOG_TITLE = "POP 재적용";

export default function Client() {
  const [targets, setTargets] = useState<ApplyTargetEntry[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(false);

  const [selected, setSelected] = useState<ApplyTargetEntry | null>(null);
  const [preview, setPreview] = useState<ApplyPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<ApplyResult | null>(null);

  const [message, setMessage] = useState<string | null>(null);
  const [onMessageClose, setOnMessageClose] = useState<(() => void) | null>(null);

  const showMessage = (msg: string, onClose?: () => void) => {
    setMessage(msg);
    setOnMessageClose(() => onClose ?? null);
  };

  const loadTargets = async () => {
    setLoadingTargets(true);
    try {
      const rows = await fetchTargets();
      setTargets(rows);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : (e as Error).message;
      setMessage(`대상 목록 조회 실패: ${msg}`);
      setOnMessageClose(null);
    } finally {
      setLoadingTargets(false);
    }
  };

  useEffect(() => {
    loadTargets();
  }, []);

  const loadPreview = async (t: ApplyTargetEntry) => {
    setLoadingPreview(true);
    setResult(null);
    try {
      const p = await fetchPreview({
        prodPlanSeq: t.prodPlanSeq,
        popProcSeq: t.popProcSeq,
        toTemplateSeq: t.latestTemplateSeq,
      });
      setPreview(p);
    } catch (e) {
      setPreview(null);
      const msg = e instanceof ApiError ? e.message : (e as Error).message;
      showMessage(`미리보기 조회 실패: ${msg}`);
    } finally {
      setLoadingPreview(false);
    }
  };

  const selectTarget = (t: ApplyTargetEntry) => {
    setSelected(t);
    loadPreview(t);
  };

  const runExecute = async () => {
    if (!selected) return;
    setExecuting(true);
    try {
      const r = await executeApply({
        prodPlanSeq: selected.prodPlanSeq,
        popProcSeq: selected.popProcSeq,
        toTemplateSeq: selected.latestTemplateSeq,
      });
      setConfirmOpen(false);
      setResult(r);
      setPreview(r);
      showMessage(`재적용 완료 — applySeq ${r.applySeq}`);
      await loadTargets();
      setSelected(null);
    } catch (e) {
      setConfirmOpen(false);
      if (e instanceof ApiError && e.status === 409) {
        // 드리프트 — 미리보기 이후 데이터가 바뀐 경우, 최신 미리보기를 다시 불러와 재확인을 유도한다.
        showMessage(e.message, () => {
          if (selected) loadPreview(selected);
        });
      } else {
        const msg = e instanceof ApiError ? e.message : (e as Error).message;
        showMessage(`재적용 실행 실패: ${msg}`);
      }
    } finally {
      setExecuting(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-[1400px] flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">POP 재적용</h1>
        <button
          type="button"
          onClick={loadTargets}
          className="h-8 rounded border border-gray-300 bg-white px-3 text-sm hover:bg-gray-50"
        >
          {loadingTargets ? "조회 중…" : "새로고침"}
        </button>
      </div>

      {result ? (
        <div className="flex flex-wrap items-center gap-3 border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-700">
          <span className="font-bold">재적용 완료 — applySeq {result.applySeq}</span>
          {summaryCounts(result).map((c) => (
            <span key={c.label}>
              {c.label} {c.value}
            </span>
          ))}
        </div>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-gray-700">① 재적용 대상 계획</h2>
        <TargetsTable
          targets={targets}
          selectedKey={selected ? targetKey(selected) : null}
          onSelect={selectTarget}
          loading={loadingTargets}
        />
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-gray-700">② 미리보기(diff)</h2>
          <button
            type="button"
            disabled={!selected}
            onClick={() => setConfirmOpen(true)}
            className="h-8 rounded border border-gray-300 bg-blue-600 px-3 text-sm font-bold text-white disabled:opacity-40"
          >
            재적용 실행
          </button>
        </div>
        {selected ? (
          <p className="text-[12px] text-gray-500">
            계획번호 {selected.prodPlanSeq}(공정순번 {selected.popProcSeq}) 선택됨
          </p>
        ) : (
          <p className="text-[12px] text-gray-400">위 목록에서 계획을 선택하세요</p>
        )}
        <DiffTable
          steps={preview?.steps ?? []}
          loading={loadingPreview}
          emptyLabel="미리보기 데이터가 없습니다"
        />
      </section>

      <ConfirmApplyDialog
        open={confirmOpen}
        target={selected}
        preview={preview}
        busy={executing}
        onConfirm={runExecute}
        onClose={() => setConfirmOpen(false)}
      />

      <MessageDialog
        state={message ? { title: DIALOG_TITLE, message, onYes: onMessageClose ?? undefined } : null}
        onClose={() => {
          setMessage(null);
          setOnMessageClose(null);
        }}
      />
    </main>
  );
}

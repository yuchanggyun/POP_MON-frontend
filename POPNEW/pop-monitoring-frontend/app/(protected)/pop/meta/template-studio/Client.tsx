"use client";
// app/(protected)/pop/meta/template-studio/Client.tsx
// 템플릿 스튜디오 — 화면5(proc-template) Client 델타. 편집 그리드가 없는 읽기전용 3패널
// (①계보 목록 ②Item 그리드 ③스케줄 그리드) + R1/R2 위반 패널 + [개정]/[활성 승격] 액션만 남긴다.
// 코드헬프·EditableGrid·useCrudGrid·저장 배선은 전부 제거(원본은 base/proc-template/Client.tsx 참조).

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { z } from "zod";
import { MessageDialog } from "../../work-entry/_components/MessageDialog";
import { getJson, getObject } from "../../_meta-crud/api";
import { LineageRow } from "./_components/LineageRow";
import { ReadOnlyGrid, type ReadOnlyColumn } from "./_components/ReadOnlyGrid";
import { ReviseDialog } from "./_components/ReviseDialog";
import {
  activateResultSchema,
  detailSchema,
  groupSchema,
  postObject,
  reviseResultSchema,
} from "./_lib/api";
import {
  defaultVisibleVersion,
  formatUsage,
  renderViolation,
  statusBadge,
  type PredecessorAction,
  type ReviseRequestBody,
  type RuleViolation,
  type StudioDetailResult,
  type StudioReviseResult,
  type StudioTemplateGroup,
  type StudioTemplateVersionEntry,
} from "./behaviors";

const DIALOG_TITLE = "POP 템플릿 스튜디오";

const ITEM_COLUMNS: ReadOnlyColumn[] = [
  { field: "ProcNo", label: "공정순서" },
  { field: "ProcTypeName", label: "공정흐름명" },
  { field: "ToProcNo", label: "후속공정순서" },
  { field: "IsLastProc", label: "최종공정여부" },
];

const SCHEDULE_COLUMNS: ReadOnlyColumn[] = [
  { field: "ProcName", label: "공정명" },
  { field: "ProcLocName", label: "공정로케이션" },
  { field: "WorkStrDay", label: "시작일자" },
  { field: "WorkStrTime", label: "시작시간" },
  { field: "WorkEndDay", label: "종료일자" },
  { field: "WorkEndTime", label: "종료시간" },
  { field: "WorkerQty", label: "작업인원수" },
  { field: "AllManHour", label: "총공수" },
];

export default function Client() {
  const [groups, setGroups] = useState<StudioTemplateGroup[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [expandedRoots, setExpandedRoots] = useState<Set<number>>(new Set());

  const [selectedTemplateSeq, setSelectedTemplateSeq] = useState<number>(0);
  const [detail, setDetail] = useState<StudioDetailResult | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [confirmActivate, setConfirmActivate] = useState(false);

  const [reviseOpen, setReviseOpen] = useState(false);
  const [reviseNote, setReviseNote] = useState("");
  const [reviseAction, setReviseAction] = useState<PredecessorAction | null>(null);
  const [reviseBusy, setReviseBusy] = useState(false);
  const [activateBusy, setActivateBusy] = useState(false);
  const [lastRevised, setLastRevised] = useState<StudioReviseResult | null>(null);

  const loadTemplates = async () => {
    setLoadingList(true);
    try {
      const data = await getJson(
        "/api/pop/meta/studio/templates",
        groupSchema as unknown as z.ZodType<StudioTemplateGroup>,
      );
      setGroups(data);
    } catch (e) {
      setMessage(`계보 목록 조회 실패: ${(e as Error).message}`);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadDetail = async (templateSeq: number) => {
    setLoadingDetail(true);
    try {
      const data = await getObject(
        `/api/pop/meta/studio/templates/${templateSeq}/detail`,
        detailSchema as unknown as z.ZodType<StudioDetailResult>,
      );
      setDetail(data);
    } catch (e) {
      setMessage(`디테일 조회 실패: ${(e as Error).message}`);
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const selectVersion = (entry: StudioTemplateVersionEntry) => {
    setSelectedTemplateSeq(entry.templateSeq);
    loadDetail(entry.templateSeq);
  };

  const toggleExpand = (rootSeq: number) => {
    setExpandedRoots((prev) => {
      const next = new Set(prev);
      if (next.has(rootSeq)) next.delete(rootSeq);
      else next.add(rootSeq);
      return next;
    });
  };

  const selectedEntry = useMemo<StudioTemplateVersionEntry | null>(() => {
    for (const g of groups) {
      const hit = g.versions.find((v) => v.templateSeq === selectedTemplateSeq);
      if (hit) return hit;
    }
    return null;
  }, [groups, selectedTemplateSeq]);

  const violations: RuleViolation[] = detail?.violations ?? [];

  const openRevise = () => {
    setReviseNote("");
    setReviseAction(null);
    setReviseOpen(true);
  };

  const submitRevise = async () => {
    if (!reviseAction || selectedTemplateSeq <= 0) return;
    setReviseBusy(true);
    try {
      const body: ReviseRequestBody = {
        note: reviseNote.trim() === "" ? null : reviseNote,
        predecessorAction: reviseAction,
      };
      const result = await postObject(
        `/api/pop/meta/studio/templates/${selectedTemplateSeq}/revise`,
        body,
        reviseResultSchema as unknown as z.ZodType<StudioReviseResult>,
      );
      setReviseOpen(false);
      setLastRevised(result);
      setMessage(`개정 완료 — 버전 v${result.version} 생성됨 (TemplateSeq ${result.newTemplateSeq})`);
      await loadTemplates();
      setSelectedTemplateSeq(result.newTemplateSeq);
      await loadDetail(result.newTemplateSeq);
    } catch (e) {
      setMessage(`개정 실패: ${(e as Error).message}`);
    } finally {
      setReviseBusy(false);
    }
  };

  const runActivate = async () => {
    if (selectedTemplateSeq <= 0) return;
    setActivateBusy(true);
    try {
      await postObject(
        `/api/pop/meta/studio/templates/${selectedTemplateSeq}/activate`,
        undefined,
        activateResultSchema as unknown as z.ZodType<{ activated: true }>,
      );
      setMessage("활성 승격되었습니다.");
      await loadTemplates();
    } catch (e) {
      setMessage(`활성 승격 실패: ${(e as Error).message}`);
    } finally {
      setActivateBusy(false);
    }
  };

  return (
    <main className="mx-auto flex max-w-[1600px] flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">POP 템플릿 스튜디오</h1>
        <button
          type="button"
          onClick={loadTemplates}
          className="h-8 rounded border border-gray-300 bg-white px-3 text-sm hover:bg-gray-50"
        >
          {loadingList ? "조회 중…" : "새로고침"}
        </button>
      </div>

      {lastRevised ? (
        <p className="border border-blue-200 bg-blue-50 px-3 py-2 text-[13px] font-semibold text-blue-700">
          최근 개정: TemplateSeq {lastRevised.newTemplateSeq} → 버전 v{lastRevised.version}
        </p>
      ) : null}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* ① 계보 목록 */}
        <section className="flex min-w-0 flex-col gap-2 lg:w-1/3">
          <h2 className="text-sm font-medium text-gray-700">템플릿 계보</h2>
          <div className="flex flex-col gap-2">
            {groups.map((g) => {
              const primary = defaultVisibleVersion(g);
              const expanded = expandedRoots.has(g.rootSeq);
              const older = g.versions.filter((v) => v.templateSeq !== primary?.templateSeq);
              return (
                <div key={g.rootSeq} className="border border-gray-200">
                  {primary ? (
                    <LineageRow
                      entry={primary}
                      selected={selectedTemplateSeq === primary.templateSeq}
                      onSelect={() => selectVersion(primary)}
                    />
                  ) : null}
                  {older.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => toggleExpand(g.rootSeq)}
                      className="w-full border-t border-gray-100 bg-gray-50 px-2 py-1 text-left text-[11px] text-gray-500 hover:bg-gray-100"
                    >
                      {expanded ? "▲ 이전 버전 접기" : `▼ 이전 버전 ${older.length}건 보기`}
                    </button>
                  ) : null}
                  {expanded
                    ? older.map((v) => (
                        <LineageRow
                          key={v.templateSeq}
                          entry={v}
                          selected={selectedTemplateSeq === v.templateSeq}
                          onSelect={() => selectVersion(v)}
                          indent
                        />
                      ))
                    : null}
                </div>
              );
            })}
            {groups.length === 0 && !loadingList ? (
              <p className="px-2 py-6 text-center text-[12px] text-gray-400">
                계보 데이터가 없습니다 (DDL 백필 필요 가능)
              </p>
            ) : null}
          </div>
        </section>

        {/* ②③ 상세 — Item/스케줄 읽기전용 그리드 + 위반 패널 */}
        <section className="flex min-w-0 flex-col gap-3 lg:w-2/3">
          <div className="flex items-center justify-between border border-gray-200 bg-gray-50 px-3 py-2">
            <div className="text-[13px] text-gray-700">
              {selectedEntry ? (
                <>
                  <span className="font-bold">{selectedEntry.templateName}</span>
                  <span className="ml-2 text-gray-500">v{selectedEntry.version}</span>
                  <span
                    className={`ml-2 rounded-full border px-1.5 py-0.5 text-[10.5px] font-bold ${statusBadge(selectedEntry.status).cls}`}
                  >
                    {statusBadge(selectedEntry.status).label}
                  </span>
                  <span className="ml-2 text-[11px] text-gray-400">{formatUsage(selectedEntry)}</span>
                </>
              ) : (
                <span className="text-gray-400">좌측 계보 목록에서 버전을 선택하세요</span>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={selectedTemplateSeq <= 0}
                onClick={openRevise}
                className="h-8 rounded border border-gray-300 bg-white px-3 text-sm disabled:opacity-40"
              >
                개정
              </button>
              <button
                type="button"
                disabled={selectedTemplateSeq <= 0 || selectedEntry?.status === "A" || activateBusy}
                onClick={() => setConfirmActivate(true)}
                className="h-8 rounded border border-gray-300 bg-white px-3 text-sm disabled:opacity-40"
              >
                {activateBusy ? "처리 중…" : "활성 승격"}
              </button>
            </div>
          </div>

          {violations.length > 0 ? (
            <div className="border border-amber-300 bg-amber-50 px-3 py-2">
              <p className="mb-1 text-[12px] font-bold text-amber-700">
                R1/R2 위반 {violations.length}건
              </p>
              <ul className="flex flex-col gap-0.5 text-[12px] text-amber-800">
                {violations.map((v, idx) => (
                  <li key={`${v.rule}-${v.row}-${idx}`}>{renderViolation(v)}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-gray-700">공정순서 (읽기전용)</h2>
              <Link
                href="/pop/base/proc-template"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] text-blue-600 hover:underline"
              >
                화면5에서 편집 ↗
              </Link>
            </div>
            {loadingDetail ? <p className="text-[12px] text-gray-400">조회 중…</p> : null}
            <ReadOnlyGrid
              columns={ITEM_COLUMNS}
              rows={detail?.items ?? []}
              keyField="Serl"
              emptyLabel="Item 데이터가 없습니다"
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-gray-700">공정계획 (읽기전용)</h2>
              <Link
                href="/pop/base/proc-template-plan"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] text-blue-600 hover:underline"
              >
                화면6에서 편집 ↗
              </Link>
            </div>
            <ReadOnlyGrid
              columns={SCHEDULE_COLUMNS}
              rows={detail?.schedule ?? []}
              keyField="PoPProcSerl"
              emptyLabel="스케줄 데이터가 없습니다"
            />
          </div>
        </section>
      </div>

      <ReviseDialog
        open={reviseOpen}
        note={reviseNote}
        action={reviseAction}
        busy={reviseBusy}
        onChangeNote={setReviseNote}
        onChangeAction={setReviseAction}
        onSubmit={submitRevise}
        onClose={() => setReviseOpen(false)}
      />

      <MessageDialog
        state={
          confirmActivate
            ? {
                title: DIALOG_TITLE,
                message: "현재 선택한 버전을 활성으로 승격하시겠습니까? (R1/R2 위반 시 거부됩니다)",
                confirm: true,
                onYes: runActivate,
              }
            : message
              ? { title: DIALOG_TITLE, message }
              : null
        }
        onClose={() => {
          setConfirmActivate(false);
          setMessage(null);
        }}
      />
    </main>
  );
}

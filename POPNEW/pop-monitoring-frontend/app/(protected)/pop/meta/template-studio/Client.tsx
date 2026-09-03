"use client";
// app/(protected)/pop/meta/template-studio/Client.tsx
// 템플릿 스튜디오 — 화면5(proc-template) Client 델타. 편집 그리드가 없는 읽기전용 3패널
// (①계보 목록 ②Item 그리드 ③스케줄 그리드) + R1/R2 위반 패널 + [개정]/[활성 승격] 액션만 남긴다.
// 코드헬프·EditableGrid·useCrudGrid·저장 배선은 전부 제거(원본은 base/proc-template/Client.tsx 참조).
// UI: "Steelworks Console" 디자인 시스템(_meta-crud/meta-theme.css) 정렬 — 시각 전용, 로직 무변경.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { z } from "zod";
import { MessageDialog } from "../../work-entry/_components/MessageDialog";
import "../../_meta-crud/meta-theme.css";
import { MetaPanel, MetaPageHeader } from "../../_meta-crud/MetaPanel";
import { getJson, getObject } from "../../_meta-crud/api";
import { LineageRow } from "./_components/LineageRow";
import { ReadOnlyGrid, type ReadOnlyColumn } from "./_components/ReadOnlyGrid";
import { ReviseDialog } from "./_components/ReviseDialog";
import { CloneDialog } from "./_components/CloneDialog";
import {
  activateResultSchema,
  cloneResultSchema,
  detailSchema,
  groupSchema,
  postObject,
  reviseResultSchema,
} from "./_lib/api";
import {
  defaultCloneName,
  defaultVisibleVersion,
  filterGroups,
  formatUsage,
  isDuplicateName,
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
  const [keyword, setKeyword] = useState("");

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

  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneName, setCloneName] = useState("");
  const [cloneNote, setCloneNote] = useState("");
  const [cloneBusy, setCloneBusy] = useState(false);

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

  // 계보 조회조건 — 42건 규모라 서버 재조회 없이 즉시 필터(behaviors.filterGroups). 선택 상태는 필터와 무관하게 유지.
  const visibleGroups = useMemo(() => filterGroups(groups, keyword), [groups, keyword]);

  const selectedEntry = useMemo<StudioTemplateVersionEntry | null>(() => {
    for (const g of groups) {
      const hit = g.versions.find((v) => v.templateSeq === selectedTemplateSeq);
      if (hit) return hit;
    }
    return null;
  }, [groups, selectedTemplateSeq]);

  const violations: RuleViolation[] = detail?.violations ?? [];

  // 복제 이름 중복 사전 판정(UX 선차단) — 최종 판정은 화면5 Check SP.
  const cloneDuplicate = useMemo(() => isDuplicateName(groups, cloneName), [groups, cloneName]);

  const openClone = () => {
    if (!selectedEntry) return;
    setCloneName(defaultCloneName(selectedEntry.templateName));
    setCloneNote("");
    setCloneOpen(true);
  };

  const submitClone = async () => {
    if (selectedTemplateSeq <= 0 || cloneName.trim() === "" || cloneDuplicate) return;
    setCloneBusy(true);
    try {
      const result = await postObject(
        `/api/pop/meta/studio/templates/${selectedTemplateSeq}/clone`,
        { templateName: cloneName.trim(), note: cloneNote.trim() === "" ? null : cloneNote },
        cloneResultSchema as unknown as z.ZodType<StudioReviseResult>,
      );
      setCloneOpen(false);
      setMessage(`복제 완료 — TemplateSeq ${result.newTemplateSeq} (v1 초안)`);
      await loadTemplates();
      setSelectedTemplateSeq(result.newTemplateSeq);
      await loadDetail(result.newTemplateSeq);
    } catch (e) {
      setMessage(`복제 실패: ${(e as Error).message}`);
    } finally {
      setCloneBusy(false);
    }
  };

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
        <MetaPageHeader title="POP 템플릿 스튜디오" />
        <button type="button" onClick={loadTemplates} className="pmx-btn">
          {loadingList ? "조회 중…" : "새로고침"}
        </button>
      </div>

      {lastRevised ? (
        <p className="rounded-[4px] border border-[var(--pmx-info)] bg-[var(--pmx-info-soft)] px-3 py-2 text-[13px] font-semibold text-[var(--pmx-info)]">
          최근 개정: TemplateSeq {lastRevised.newTemplateSeq} → 버전 v{lastRevised.version}
        </p>
      ) : null}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* ① 계보 목록 — 3패널 레이아웃이라 MetaPanel 대신 동형 시각 레시피만 적용 */}
        <section className="flex min-w-0 flex-col gap-2 lg:w-1/3">
          <div className="rounded-[4px] border border-[var(--pmx-line)] border-t-2 border-t-[var(--pmx-primary)] bg-[var(--pmx-surface)]">
            <header className="flex min-h-[38px] items-center justify-between gap-2 border-b border-[var(--pmx-line)] px-3">
              <h2 className="pmx-section">템플릿 계보</h2>
              <span className="font-mono text-[11px] tabular-nums text-[var(--pmx-faint)]">
                {keyword.trim() ? `${visibleGroups.length} / ${groups.length}` : `${groups.length}`}
              </span>
            </header>
            <form
              className="flex items-end gap-2 border-b border-[var(--pmx-line)] bg-[#f9fafb] px-2.5 py-2"
              onSubmit={(e) => e.preventDefault()}
            >
              <label className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="pmx-label">템플릿명</span>
                <input
                  type="text"
                  className="pmx-control w-full"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="키워드 입력 — 즉시 필터"
                  aria-label="템플릿명 키워드"
                />
              </label>
              {keyword ? (
                <button type="button" onClick={() => setKeyword("")} className="pmx-btn px-3">
                  지우기
                </button>
              ) : null}
            </form>
            <div className="flex flex-col gap-2 p-2.5">
              {visibleGroups.map((g) => {
                const primary = defaultVisibleVersion(g);
                const expanded = expandedRoots.has(g.rootSeq);
                const older = g.versions.filter((v) => v.templateSeq !== primary?.templateSeq);
                return (
                  <div key={g.rootSeq} className="rounded-[3px] border border-[var(--pmx-line)]">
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
                        className="w-full border-t border-[var(--pmx-line)] bg-[#eef2f5] px-2 py-1 text-left text-[11px] text-[var(--pmx-muted)] hover:bg-[#e5eaef]"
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
                <p className="px-2 py-6 text-center text-[12px] text-[var(--pmx-faint)]">
                  계보 데이터가 없습니다 (DDL 백필 필요 가능)
                </p>
              ) : null}
              {groups.length > 0 && visibleGroups.length === 0 ? (
                <p className="px-2 py-6 text-center text-[12px] text-[var(--pmx-faint)]">
                  일치하는 템플릿이 없습니다
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {/* ②③ 상세 — Item/스케줄 읽기전용 그리드 + 위반 패널 */}
        <section className="flex min-w-0 flex-col gap-3 lg:w-2/3">
          <MetaPanel
            title="버전 정보"
            actions={
              <>
                <button
                  type="button"
                  disabled={selectedTemplateSeq <= 0}
                  onClick={openClone}
                  className="pmx-btn"
                >
                  복제
                </button>
                <button
                  type="button"
                  disabled={selectedTemplateSeq <= 0}
                  onClick={openRevise}
                  className="pmx-btn"
                >
                  개정
                </button>
                <button
                  type="button"
                  disabled={selectedTemplateSeq <= 0 || selectedEntry?.status === "A" || activateBusy}
                  onClick={() => setConfirmActivate(true)}
                  className="pmx-btn pmx-btn-primary"
                >
                  {activateBusy ? "처리 중…" : "활성 승격"}
                </button>
              </>
            }
          >
            <div className="text-[13px]">
              {selectedEntry ? (
                <>
                  <span className="font-bold text-[var(--pmx-ink)]">{selectedEntry.templateName}</span>
                  <span className="ml-2 text-[var(--pmx-muted)]">v{selectedEntry.version}</span>
                  <span className={`ml-2 ${statusBadge(selectedEntry.status).cls}`}>
                    {statusBadge(selectedEntry.status).label}
                  </span>
                  <span className="ml-2 text-[11px] text-[var(--pmx-faint)]">
                    {formatUsage(selectedEntry)}
                  </span>
                </>
              ) : (
                <span className="text-[var(--pmx-faint)]">좌측 계보 목록에서 버전을 선택하세요</span>
              )}
            </div>
          </MetaPanel>

          {violations.length > 0 ? (
            <div className="rounded-[4px] border border-[var(--pmx-line)] border-l-2 border-l-[var(--pmx-amber)] bg-[var(--pmx-amber-soft)] px-3 py-2">
              <p className="mb-1 text-[12px] font-bold text-[var(--pmx-amber)]">
                R1/R2 위반 {violations.length}건
              </p>
              <ul className="flex flex-col gap-0.5 text-[12px] text-[var(--pmx-amber)]">
                {violations.map((v, idx) => (
                  <li key={`${v.rule}-${v.row}-${idx}`}>{renderViolation(v)}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <MetaPanel
            title="공정순서 (읽기전용)"
            actions={
              <Link
                href="/pop/base/proc-template"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] text-[var(--pmx-primary-hi)] hover:underline"
              >
                화면5에서 편집 ↗
              </Link>
            }
          >
            {loadingDetail ? <p className="mb-1 text-[12px] text-[var(--pmx-faint)]">조회 중…</p> : null}
            <ReadOnlyGrid
              columns={ITEM_COLUMNS}
              rows={detail?.items ?? []}
              keyField="Serl"
              emptyLabel="Item 데이터가 없습니다"
            />
          </MetaPanel>

          <MetaPanel
            title="공정계획 (읽기전용)"
            actions={
              <Link
                href={
                  selectedTemplateSeq > 0
                    ? `/pop/base/proc-template-plan?templateSeq=${selectedTemplateSeq}`
                    : "/pop/base/proc-template-plan"
                }
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] text-[var(--pmx-primary-hi)] hover:underline"
              >
                화면6에서 편집 ↗
              </Link>
            }
          >
            <ReadOnlyGrid
              columns={SCHEDULE_COLUMNS}
              rows={detail?.schedule ?? []}
              keyField="PoPProcSerl"
              emptyLabel="스케줄 데이터가 없습니다"
            />
          </MetaPanel>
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

      <CloneDialog
        open={cloneOpen}
        sourceName={selectedEntry?.templateName ?? ""}
        name={cloneName}
        note={cloneNote}
        duplicate={cloneDuplicate}
        busy={cloneBusy}
        onChangeName={setCloneName}
        onChangeNote={setCloneNote}
        onSubmit={submitClone}
        onClose={() => setCloneOpen(false)}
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

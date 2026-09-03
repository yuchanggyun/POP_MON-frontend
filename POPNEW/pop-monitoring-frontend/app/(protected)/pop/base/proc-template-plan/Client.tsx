"use client";
// POP 공정템플릿계획_evdm (2003606) — 원화면 스냅샷 충실 재작성(2026-09-03).
// 구성: 툴바[신규·조회·저장] + 공정템플릿 검색 1개 + 공정 스케줄 그리드(SSNew2) 단일.
// 제거: 생산계획 후보 마스터·검색 6필드·더블클릭 실적조회(= 화면9 /pop/plan/create 기능 복제분).
// 설계: docs/superpowers/specs/2026-09-03-proc-template-plan-redesign-design.md
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/base-proc-template-plan.json";
import "../../_meta-crud/meta-theme.css";
import { MessageDialog, DialogState } from "../../work-entry/_components/MessageDialog";
import { MetaPageHeader } from "../../_meta-crud/MetaPanel";
import { SearchSelect } from "../../_shared/SearchSelect";
import { getJson, getObject, postRaw } from "../../_meta-crud/api";
import type { ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import PlanGrid from "./PlanGrid";
import {
  applyCellChange,
  buildSavePayload,
  extractSaveError,
  isGroupHeader,
  Lookups,
  newRowDefaults,
  parseTemplateSeqParam,
  withRowKey,
} from "./behaviors";

const screen = config as unknown as ScreenConfig;
const API = "/api/pop/base/proc-template-plan";
const DIALOG_TITLE = "POP 공정템플릿계획";

// SP 반환 컬럼을 편집 왕복에 그대로 보존해야 하므로(PK 5키·seq 자원) 관대한 record 스키마.
const anyRow = z.record(z.string(), z.unknown());
const lookupRow = z.object({ seq: z.number(), name: z.string() });
// lookups 응답의 factUnits/models/itemClasses는 이 화면이 쓰지 않는다(z.object가 무시).
const lookupsSchema = z.object({ templates: z.array(lookupRow), procLocs: z.array(lookupRow) });
// 저장 응답 { ok, result }(단일 MERGE 체인) — 전역 인터셉터가 { success, data }로 감싼다.
const saveResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({ ok: z.boolean(), result: z.unknown().nullable() }).nullable(),
});

async function postSave(rows: unknown): Promise<{ ok: boolean; result: unknown }> {
  const raw = await postRaw(`${API}/save`, { rows }); // credentials:"include"는 postRaw 한 곳에만
  return saveResponseSchema.parse(raw).data ?? { ok: false, result: null };
}

/** 다이얼로그용 오류 문구: zod 경계 위반은 원문(JSON 이슈 목록) 대신 고정 문구, 비-Error throw도 안전하게. */
function errorMessage(e: unknown): string {
  if (e instanceof z.ZodError) return "응답 형식 오류";
  return e instanceof Error ? e.message : String(e);
}

export default function Client() {
  const gridDef = screen.grids[1]; // SSNew2 — 원화면에 실존하는 유일한 그리드
  const params = useSearchParams();
  const grid = useCrudGrid("_rowKey");

  const [lk, setLk] = useState<Lookups>({ templates: [], procLocs: [] });
  const [templateSeq, setTemplateSeq] = useState(0); // 검색 셀렉트 값
  const [loadedSeq, setLoadedSeq] = useState(0); // 그리드에 적재된 템플릿(0=미적재)
  const [selKey, setSelKey] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const deepLinked = useRef(false);

  const fail = (prefix: string, e: unknown) =>
    setDialog({ title: DIALOG_TITLE, message: `${prefix}: ${errorMessage(e)}` });

  const loadSchedule = async (seq: number, opts: { rethrow?: boolean } = {}) => {
    setLoading(true);
    try {
      const data = await getJson(`${API}/schedule?templateSeq=${seq}`, anyRow);
      grid.load(withRowKey(data));
      setLoadedSeq(seq);
      setSelKey(null);
    } catch (e) {
      if (opts.rethrow) throw e;
      fail("조회 실패", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getObject(`${API}/lookups`, lookupsSchema)
      .then(setLk)
      .catch((e: unknown) => fail("콤보 로드 실패", e));
  }, []);

  // 딥링크 ?templateSeq=N (템플릿 스튜디오 "화면6에서 편집") — 마운트 시 1회 선택+자동조회.
  useEffect(() => {
    if (deepLinked.current) return;
    deepLinked.current = true;
    const seq = parseTemplateSeqParam(params.get("templateSeq"));
    if (seq > 0) {
      setTemplateSeq(seq);
      void loadSchedule(seq);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirtyCount = useMemo(() => buildSavePayload(grid.dirtyRows).length, [grid.dirtyRows]);
  const groupCount = useMemo(() => grid.rows.filter((r) => r.state !== "A" && isGroupHeader(r.data)).length, [grid.rows]);
  const loadedName = lk.templates.find((t) => t.seq === loadedSeq)?.name ?? `템플릿 ${loadedSeq}`;

  const onQuery = () => {
    if (loading || saving) return;
    if (templateSeq <= 0) {
      setDialog({ title: DIALOG_TITLE, message: "공정템플릿을 선택하세요." });
      return;
    }
    if (grid.dirtyRows.length > 0) {
      setDialog({
        title: DIALOG_TITLE,
        message: `저장하지 않은 변경 ${grid.dirtyRows.length}건이 있습니다. 버리고 조회할까요?`,
        confirm: true,
        onYes: () => void loadSchedule(templateSeq),
      });
      return;
    }
    void loadSchedule(templateSeq);
  };

  const onNew = () => {
    if (loadedSeq <= 0) {
      setDialog({ title: DIALOG_TITLE, message: "먼저 공정템플릿을 조회하세요." });
      return;
    }
    grid.addRow(newRowDefaults(loadedSeq));
  };

  const onCellChange = (key: string, field: string, value: unknown) =>
    grid.updateCell(key, field, value, (d, f, v) => applyCellChange(d, f, v, lk));

  const doSave = async () => {
    setSaving(true);
    try {
      const res = await postSave(buildSavePayload(grid.dirtyRows));
      if (!res.ok) {
        setDialog({ title: DIALOG_TITLE, message: `저장 실패: ${extractSaveError(res.result)}` });
        return;
      }
      setDialog({ title: DIALOG_TITLE, message: "저장되었습니다." });
      // Lua mtd5_exec7: 저장 후 자동 재조회. 저장은 이미 반영됐으므로 재조회 실패는 별도 문구로 구분한다.
      try {
        await loadSchedule(loadedSeq, { rethrow: true });
      } catch (e) {
        setDialog({ title: DIALOG_TITLE, message: `저장은 완료되었습니다. 재조회 실패: ${errorMessage(e)}` });
      }
    } catch (e) {
      fail("저장 실패", e);
    } finally {
      setSaving(false);
    }
  };

  const onSave = () => {
    if (dirtyCount === 0) {
      setDialog({ title: DIALOG_TITLE, message: "저장할 변경사항이 없습니다.\n(공정 미지정 신규행은 저장되지 않습니다)" });
      return;
    }
    setDialog({
      title: DIALOG_TITLE,
      message: `변경 ${dirtyCount}건을 저장합니다.\n저장 시 이 템플릿을 사용하는 생산계획들에 공유 반영됩니다. 계속하시겠습니까?`,
      confirm: true,
      onYes: () => void doSave(),
    });
  };

  return (
    <main className="mx-auto flex max-w-[1400px] flex-col gap-3 p-6">
      <MetaPageHeader title="POP 공정템플릿계획" pgmSeq={screen.pgmSeq} subtitle="템플릿별 공정 기본 스케줄(시작·종료 일차, 시간, 인원)" />

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[var(--pmx-line)] border-t-2 border-t-[var(--pmx-primary)] bg-[var(--pmx-surface)] px-3 py-2 shadow-[0_1px_2px_rgba(24,32,43,0.05)]">
        <div className="flex items-center gap-1.5">
          <button type="button" className="pmx-btn" onClick={onNew} disabled={loadedSeq <= 0 || saving || loading}>
            신규
          </button>
          <button type="button" className="pmx-btn" onClick={onQuery} disabled={loading || saving}>
            <span aria-hidden className="text-[14px] leading-none">⌕</span>
            조회
          </button>
          <button
            type="button"
            className="pmx-btn pmx-btn-primary min-w-[72px] justify-center"
            onClick={onSave}
            disabled={dirtyCount === 0 || saving || loadedSeq <= 0}
          >
            {saving ? "저장 중…" : "저장"}
            {dirtyCount > 0 && !saving ? (
              <span className="rounded-full bg-white/25 px-1.5 text-[11px] font-bold tabular-nums">{dirtyCount}</span>
            ) : null}
          </button>
        </div>
        <label
          className="flex items-center gap-2"
          onKeyDown={(e) => {
            // SearchSelect 내부(필터 입력·옵션)의 Enter는 preventDefault 되어 올라온다 → 무시.
            // 닫힌 트리거 버튼에서의 Enter만 조회로 연결하고, 버튼 기본 동작(클릭→드롭다운 열림)은 막는다.
            if (e.key !== "Enter" || e.defaultPrevented) return;
            if ((e.target as HTMLElement).tagName !== "BUTTON") return;
            e.preventDefault();
            onQuery();
          }}
        >
          <span className="pmx-label">공정템플릿</span>
          <SearchSelect items={lk.templates} value={templateSeq} onChange={setTemplateSeq} placeholder="템플릿 선택" width={260} />
        </label>
      </section>

      <div className="flex items-center gap-3 px-0.5 text-[12px] text-[var(--pmx-muted)]">
        {loading ? (
          <span>조회 중…</span>
        ) : loadedSeq > 0 ? (
          <>
            <span className="font-semibold text-[var(--pmx-ink)]">{loadedName}</span>
            <span className="tabular-nums">{grid.rows.length}행</span>
            <span className="tabular-nums">그룹 {groupCount}</span>
            <span className="text-[var(--pmx-faint)]">그룹행은 읽기전용 · 시작/종료일자는 생산계획 시작일 기준 n일차</span>
          </>
        ) : (
          <span className="text-[var(--pmx-faint)]">공정템플릿을 선택하고 조회하세요</span>
        )}
      </div>

      <PlanGrid columns={gridDef.columns} rows={grid.rows} procLocs={lk.procLocs} selectedKey={selKey} onSelect={setSelKey} onCellChange={onCellChange} />

      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </main>
  );
}

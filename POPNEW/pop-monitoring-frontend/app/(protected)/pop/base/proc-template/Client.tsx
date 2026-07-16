"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/base-proc-template.json";
import { MessageDialog } from "../../work-entry/_components/MessageDialog";
import CrudToolbar from "../../_meta-crud/CrudToolbar";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { apiBase, getJson, getObject } from "../../_meta-crud/api";
import { LookupRow, ScreenColumn, ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import {
  procTemplateBehaviors as behaviors,
  MASTER_CODEHELP,
  DETAIL_CODEHELP,
  lastProcKeysToClear,
  Lookups,
} from "./behaviors";

const screen = config as unknown as ScreenConfig;
const DIALOG_TITLE = "POP 공정템플릿등록";

// 마스터/디테일 행은 컬럼 수가 많고 SP가 반환하는 seq 자원 컬럼을 편집 왕복에 그대로 보존해야
// 하므로(ClassSeq/ProcTypeSeq/Serl 등) 관대한 record 스키마로 전 컬럼을 통과시킨다.
const anyRow = z.record(z.string(), z.unknown());

const lookupRow = z.object({ seq: z.number(), name: z.string() });
const lookupsSchema = z.object({
  classes: z.array(lookupRow),
  procTypes: z.array(lookupRow),
});

// 화면5 저장 응답은 { ok, results:{ saveMaster, saveItem } }(2체인)로,
// 화면4의 { ok, results:{ saveMaster, saveItem, saveSub } }(3체인)와 다르다(saveSub 없음).
// 엔진을 수정하지 않고 화면 로컬 POST 유틸로 이 계약만 언랩한다(이스케이프 해치). 분기 흐름에 따라
// 일부 체인 키가 부재할 수 있으므로 optional·nullable.
const chainResult = z.object({
  ok: z.boolean(),
  rows: z.array(z.record(z.string(), z.unknown())),
});
const saveResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      ok: z.boolean(),
      results: z.object({
        saveMaster: chainResult.nullable().optional(),
        saveItem: chainResult.nullable().optional(),
      }),
    })
    .nullable(),
});
type SaveResult = NonNullable<z.infer<typeof saveResponseSchema>["data"]>;

async function postSave(body: unknown): Promise<SaveResult> {
  const res = await fetch(`${apiBase()}/api/pop/base/proc-template/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (raw as { message?: string; error?: { message?: string } } | null)?.error?.message ??
      (raw as { message?: string } | null)?.message ??
      `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return saveResponseSchema.parse(raw).data ?? { ok: false, results: {} };
}

/** nchar 패딩 체크박스값 정규화: 트림 후 '1'만 '1', 그 외 '0'(백엔드 normBool 동형). */
function normBool(v: unknown): string {
  return String(v ?? "").trim() === "1" ? "1" : "0";
}

const WRITE_ENABLED = true; // 게이트는 백엔드가 최종 차단(403) — UI는 시도 허용, 실패 메시지 표출

export default function Client() {
  const masterGridDef = screen.grids[0];
  const detailGridDef = screen.grids[1];

  // 마스터 코드헬프 컬럼(ClassName)에 seqField 주입 — 화면4는 마스터가 plain이었으나 화면5는 신규.
  const masterColumns: ScreenColumn[] = useMemo(
    () =>
      masterGridDef.columns.map((c) => {
        const map = MASTER_CODEHELP[c.dataField];
        return map ? { ...c, seqField: map.seqField } : c;
      }),
    [masterGridDef],
  );
  // 디테일 코드헬프 컬럼(ProcTypeName)에 seqField 주입. const가 컬럼별 유일(2000139)이라
  // 화면4의 합성 콤보키 치환은 불요.
  const detailColumns: ScreenColumn[] = useMemo(
    () =>
      detailGridDef.columns.map((c) => {
        const map = DETAIL_CODEHELP[c.dataField];
        return map ? { ...c, seqField: map.seqField } : c;
      }),
    [detailGridDef],
  );

  // 조회조건 = TemplateName 1개(스펙 §10-2). evdm_SPDPOPProcTemplateQuery는 ClassName을 필터하지 않으므로
  // config에 ClassName 코드헬프 searchControl이 남아있어도 렌더하지 않는다(원본 SP 충실).
  // TemplateName 중복(txtTemplateNameQ/txtTemplateName)은 dataField 기준 1회만(화면4 선례).
  const searchControls = useMemo(() => {
    const seen = new Set<string>();
    return screen.searchControls.filter((c) => {
      if (c.dataField !== "TemplateName") return false;
      if (seen.has(c.dataField)) return false;
      seen.add(c.dataField);
      return true;
    });
  }, []);

  const master = useCrudGrid("TemplateSeq");
  const detail = useCrudGrid("Serl");
  const [search, setSearch] = useState<Record<string, string>>({ TemplateName: "" });
  const [lk, setLk] = useState<Lookups>({ classes: [], procTypes: [] });
  const [selectedTemplateSeq, setSelectedTemplateSeq] = useState<number>(0);
  const [masterSel, setMasterSel] = useState<string | null>(null);
  const [detailSel, setDetailSel] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // 마스터·디테일 공용 comboItems: 원본 const로 키잉(컬럼별 유일 — 화면4의 합성 콤보키 불요).
  const comboItems = useMemo<Record<number, LookupRow[]>>(
    () => ({ 2000084: lk.classes, 2000139: lk.procTypes }),
    [lk],
  );

  useEffect(() => {
    // lookups는 { success, data:{classes,procTypes} }(객체) → getObject 언랩.
    getObject<Lookups>(
      "/api/pop/base/proc-template/lookups",
      lookupsSchema as unknown as z.ZodType<Lookups>,
    )
      .then(setLk)
      .catch((e: Error) => setMessage(`콤보 로드 실패: ${e.message}`));
  }, []);

  const queryMaster = async () => {
    setLoading(true);
    try {
      const data = await getJson(
        `/api/pop/base/proc-template/list?templateName=${encodeURIComponent(search.TemplateName ?? "")}`,
        anyRow,
      );
      master.load(data as unknown as Record<string, unknown>[]);
      detail.load([]);
      setSelectedTemplateSeq(0);
      setMasterSel(null);
      setDetailSel(null);
    } catch (e) {
      setMessage(`조회 실패: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const drillDetail = async (templateSeq: number) => {
    setSelectedTemplateSeq(templateSeq);
    setDetailSel(null);
    try {
      const data = await getJson(
        `/api/pop/base/proc-template/detail?templateSeq=${templateSeq}`,
        anyRow,
      );
      // 디테일 Query가 ProcTypeName을 조인 반환하므로 화면4의 enrichDetailNames 없이 바로 적재.
      detail.load(data as unknown as Record<string, unknown>[]);
    } catch (e) {
      setMessage(`디테일 조회 실패: ${(e as Error).message}`);
    }
  };

  const onMasterSelect = (key: string) => {
    setMasterSel(key);
    const row = master.rows.find((r) => r.key === key);
    if (row && Number(row.data.TemplateSeq) > 0) drillDetail(Number(row.data.TemplateSeq));
  };

  // 마스터 셀 변경: ClassName 코드헬프 왕복(화면4는 마스터가 plain이었음 — 화면5 신규).
  const onMasterCellChange = (key: string, field: string, value: unknown) =>
    master.updateCell(key, field, value, (d, f, v) =>
      behaviors.applyMasterCellChange(d, f, v, lk),
    );

  // 디테일 셀 변경: 코드헬프 왕복(behaviors) + IsLastProc 단일선택 상호배제(mtd12) — 화면4와 동일.
  const onDetailCellChange = (key: string, field: string, value: unknown) => {
    detail.updateCell(key, field, value, (d, f, v) =>
      behaviors.applyDetailCellChange(d, f, v, lk),
    );
    if (field === "IsLastProc") {
      lastProcKeysToClear(detail.rows, key, value).forEach((k) =>
        detail.updateCell(k, "IsLastProc", "0"),
      );
    }
  };

  const nextProcNo = useMemo(
    () => Math.max(0, ...detail.rows.map((r) => Number(r.data.ProcNo) || 0)) + 1,
    [detail.rows],
  );

  const save = async () => {
    // 마스터: 신규 TemplateSeq=0(채번), 그 외 실 TemplateSeq.
    const masterPayload = master.dirtyRows.map((r) => ({
      WorkingTag: r.state,
      TemplateSeq: r.state === "A" ? 0 : Number(r.data.TemplateSeq),
      ClassSeq: Number(r.data.ClassSeq ?? 0),
      ClassName: String(r.data.ClassName ?? ""),
      TemplateName: String(r.data.TemplateName ?? ""),
      Remark: String(r.data.Remark ?? ""),
    }));
    // 부모키(TemplateSeq)·A행 Serl은 백엔드 주입. U/D 식별키 Serl은 DTO가 요구 → 실 Serl 전송(A=0).
    const detailPayload = detail.dirtyRows.map((r) => ({
      WorkingTag: r.state,
      Serl: r.state === "A" ? 0 : Number(r.data.Serl ?? 0),
      ProcTypeSeq: Number(r.data.ProcTypeSeq ?? 0),
      ProcTypeName: String(r.data.ProcTypeName ?? ""),
      ProcNo: Number(r.data.ProcNo ?? 0),
      IsLastProc: normBool(r.data.IsLastProc),
      ToProcNo: Number(r.data.ToProcNo ?? 0),
    }));
    if (masterPayload.length === 0 && detailPayload.length === 0) {
      setMessage("변경사항이 없습니다.");
      return;
    }
    try {
      const res = await postSave({
        master: masterPayload,
        detail: detailPayload,
        selectedTemplateSeq,
      });
      if (!res.ok) {
        // 2체인 rows 평탄화 후 Check SP 거부행(Status!=0)의 Result 표면화(교차행 검증 메시지).
        const rows = [
          ...(res.results.saveMaster?.rows ?? []),
          ...(res.results.saveItem?.rows ?? []),
        ];
        const bad = rows.find((x) => Number(x.Status ?? 0) !== 0);
        setMessage(`저장 실패: ${String(bad?.Result ?? "체크 SP 거부")}`);
        return;
      }
      setMessage("저장되었습니다.");
      await queryMaster();
    } catch (e) {
      setMessage(`저장 실패: ${(e as Error).message}`);
    }
  };

  return (
    <main className="mx-auto flex max-w-[1600px] flex-col gap-4 p-6">
      <h1 className="text-lg font-semibold">{screen.caption.replace("_evdm", "")}</h1>
      <SearchBar
        controls={searchControls}
        values={search}
        onChange={(field, v) => setSearch((prev) => ({ ...prev, [field]: v }))}
        comboItems={comboItems}
        onSubmit={queryMaster}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <section className="flex min-w-0 flex-col gap-2 lg:w-2/5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-gray-700">공정템플릿 (마스터)</h2>
            <CrudToolbar
              onQuery={queryMaster}
              onAddRow={() =>
                master.addRow({ TemplateSeq: 0, ClassSeq: 0, ClassName: "", TemplateName: "", Remark: "" })
              }
              onDeleteRow={() => masterSel && master.toggleDelete(masterSel)}
              onSave={save}
              dirtyCount={master.dirtyRows.length + detail.dirtyRows.length}
              writeEnabled={WRITE_ENABLED}
            />
          </div>
          {loading && <p className="text-sm text-gray-400">조회 중…</p>}
          <EditableGrid
            columns={masterColumns}
            rows={master.rows}
            selectedKey={masterSel}
            onSelect={onMasterSelect}
            onRowDoubleClick={(k) => behaviors.requireDoubleClickToEdit && master.setEditing(k, true)}
            onCellChange={onMasterCellChange}
            comboItems={comboItems}
          />
        </section>

        <section className="flex min-w-0 flex-col gap-2 lg:w-3/5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-gray-700">
              공정순서 (디테일)
              {selectedTemplateSeq > 0
                ? ` — TemplateSeq ${selectedTemplateSeq}`
                : " — 공정템플릿 행을 선택하세요"}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!WRITE_ENABLED || selectedTemplateSeq <= 0}
                className="h-8 rounded border border-gray-300 bg-white px-3 text-sm disabled:opacity-40"
                onClick={() =>
                  selectedTemplateSeq > 0 &&
                  detail.addRow({
                    TemplateSeq: selectedTemplateSeq,
                    Serl: 0,
                    ProcTypeSeq: 0,
                    ProcTypeName: "",
                    ProcNo: nextProcNo,
                    IsLastProc: "0",
                    ToProcNo: 0,
                  })
                }
              >
                행추가
              </button>
              <button
                type="button"
                disabled={!WRITE_ENABLED}
                className="h-8 rounded border border-gray-300 bg-white px-3 text-sm disabled:opacity-40"
                onClick={() => detailSel && detail.toggleDelete(detailSel)}
              >
                행삭제
              </button>
            </div>
          </div>
          <EditableGrid
            columns={detailColumns}
            rows={detail.rows}
            selectedKey={detailSel}
            onSelect={setDetailSel}
            onRowDoubleClick={(k) => behaviors.requireDoubleClickToEdit && detail.setEditing(k, true)}
            onCellChange={onDetailCellChange}
            comboItems={comboItems}
          />
        </section>
      </div>

      <MessageDialog
        state={message ? { title: DIALOG_TITLE, message } : null}
        onClose={() => setMessage(null)}
      />
    </main>
  );
}

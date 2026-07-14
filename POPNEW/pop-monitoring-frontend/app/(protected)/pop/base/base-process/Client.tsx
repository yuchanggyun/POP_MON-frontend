"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/base-base-process.json";
import { MessageDialog } from "../../work-entry/_components/MessageDialog";
import CrudToolbar from "../../_meta-crud/CrudToolbar";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { apiBase, getJson, getObject } from "../../_meta-crud/api";
import { LookupRow, ScreenColumn, ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import { baseProcessBehaviors as behaviors, DETAIL_CODEHELP, Lookups } from "./behaviors";

const screen = config as unknown as ScreenConfig;
const DIALOG_TITLE = "POP 공정명등록";

// 마스터(공정명): evdm_SPDPOPBaseProcessQuery
const masterRow = z.object({
  ProcSeq: z.number(),
  ProcName: z.string().nullable(),
  FileSeq: z.number().nullable(),
  FileName: z.string().nullable(),
  Remark: z.string().nullable(),
});

// 디테일(공정별 생산로케이션): evdm_SPDProcLocationQuery — ProcSeq는 nvarchar
const detailRow = z.object({
  CompanySeq: z.number(),
  BizUnit: z.number(),
  BizUnitName: z.string().nullable(),
  ProcLocSeq: z.number(),
  ProcSeq: z.union([z.string(), z.number()]).nullable(),
  LocSeq: z.number(),
  ProcName: z.string().nullable(),
  ProcLocName: z.string().nullable(),
  ProcTypeSeq: z.number(),
  ProcTypeName: z.string().nullable(),
  IsDefault: z.string().nullable(),
  LastUserSeq: z.number().nullable(),
  LastDateTime: z.string().nullable(),
});

const lookupRow = z.object({ seq: z.number(), name: z.string() });
const lookupsSchema = z.object({
  locations: z.array(lookupRow),
  procTypes: z.array(lookupRow),
});

// 화면3 저장 응답은 { ok, master:{ok,rows}|null, detail:{ok,rows}|null }(2체인)로,
// 엔진 postJson의 단일 { ok, rows } 계약과 형태가 달라 그대로 쓰면 zod 파싱이 실패한다.
// 엔진을 수정하지 않고(Task 2에서 일반화 완료) 화면 로컬 POST 유틸로 이 계약만 언랩한다(이스케이프 해치).
const chainResult = z.object({
  ok: z.boolean(),
  rows: z.array(z.record(z.string(), z.unknown())),
});
const saveResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      ok: z.boolean(),
      master: chainResult.nullable(),
      detail: chainResult.nullable(),
    })
    .nullable(),
});
type SaveResult = NonNullable<z.infer<typeof saveResponseSchema>["data"]>;

async function postSave(body: unknown): Promise<SaveResult> {
  const res = await fetch(`${apiBase()}/api/pop/base/base-process/save`, {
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
  return saveResponseSchema.parse(raw).data ?? { ok: false, master: null, detail: null };
}

const WRITE_ENABLED = true; // 게이트는 백엔드가 최종 차단(403) — UI는 시도 허용, 실패 메시지 표출

export default function Client() {
  const masterGridDef = screen.grids[0];
  const detailGridDef = screen.grids[1];

  // 디테일 코드헬프 컬럼에 seqField 주입(엔진 Task 2가 이 필드로 seq를 직접 읽음)
  const detailColumns: ScreenColumn[] = useMemo(
    () =>
      detailGridDef.columns.map((c) =>
        DETAIL_CODEHELP[c.dataField] ? { ...c, seqField: DETAIL_CODEHELP[c.dataField].seqField } : c,
      ),
    [detailGridDef],
  );

  const master = useCrudGrid("ProcSeq");
  const detail = useCrudGrid("LocSeq");
  const [search, setSearch] = useState<Record<string, string>>({ ProcName: "" });
  const [lk, setLk] = useState<Lookups>({ locations: [], procTypes: [] });
  const [selectedProcSeq, setSelectedProcSeq] = useState<number>(0);
  const [masterSel, setMasterSel] = useState<string | null>(null);
  const [detailSel, setDetailSel] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // 디테일 코드헬프 공용 comboItems: codeHelpConst → {seq,name}[]
  const comboItems = useMemo(
    () => ({ 2000140: lk.locations, 2000139: lk.procTypes }) as Record<number, LookupRow[]>,
    [lk],
  );

  useEffect(() => {
    // lookups는 { success, data:{locations,procTypes} }(객체) → getObject 언랩
    getObject<Lookups>(
      "/api/pop/base/base-process/lookups",
      lookupsSchema as unknown as z.ZodType<Lookups>,
    )
      .then(setLk)
      .catch((e: Error) => setMessage(`콤보 로드 실패: ${e.message}`));
  }, []);

  const queryMaster = async () => {
    setLoading(true);
    try {
      const data = await getJson(
        `/api/pop/base/base-process/list?procName=${encodeURIComponent(search.ProcName ?? "")}`,
        masterRow,
      );
      master.load(data as unknown as Record<string, unknown>[]);
      detail.load([]);
      setSelectedProcSeq(0);
      setMasterSel(null);
    } catch (e) {
      setMessage(`조회 실패: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const drillDetail = async (procSeq: number) => {
    setSelectedProcSeq(procSeq);
    try {
      const data = await getJson(`/api/pop/base/base-process/detail?procSeq=${procSeq}`, detailRow);
      detail.load(data as unknown as Record<string, unknown>[]);
    } catch (e) {
      setMessage(`디테일 조회 실패: ${(e as Error).message}`);
    }
  };

  const onMasterSelect = (key: string) => {
    setMasterSel(key);
    const row = master.rows.find((r) => r.key === key);
    if (row && Number(row.data.ProcSeq) > 0) drillDetail(Number(row.data.ProcSeq));
  };

  const save = async () => {
    // 마스터: 신규는 ProcSeq=0(채번), 나머지는 실 ProcSeq. WorkingTag/필드는 저장 SP 계약.
    const masterPayload = master.dirtyRows.map((r) => ({
      WorkingTag: r.state,
      ProcSeq: r.state === "A" ? 0 : Number(r.data.ProcSeq),
      ProcName: String(r.data.ProcName ?? ""),
      Remark: String(r.data.Remark ?? ""),
      FileSeq: Number(r.data.FileSeq ?? 0),
      FileName: String(r.data.FileName ?? ""),
    }));
    // 디테일: 부모키(ProcSeq)는 백엔드가 selectedProcSeq/채번값으로 주입 → 여기선 미포함.
    const detailPayload = detail.dirtyRows.map((r) => ({
      WorkingTag: r.state,
      ProcLocSeq: Number(r.data.ProcLocSeq ?? 0),
      ProcTypeSeq: Number(r.data.ProcTypeSeq ?? 0),
      LocSeq: r.state === "A" ? 0 : Number(r.data.LocSeq),
      IsDefault: String(r.data.IsDefault ?? "").trim() === "1" ? "1" : "0",
      ProcLocName: String(r.data.ProcLocName ?? ""),
      ProcTypeName: String(r.data.ProcTypeName ?? ""),
    }));
    if (masterPayload.length === 0 && detailPayload.length === 0) {
      setMessage("변경사항이 없습니다.");
      return;
    }
    try {
      const res = await postSave({
        master: masterPayload,
        detail: detailPayload,
        selectedProcSeq,
      });
      if (!res.ok) {
        const bad = [...(res.master?.rows ?? []), ...(res.detail?.rows ?? [])].find(
          (x) => Number(x.Status ?? 0) !== 0,
        );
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
        controls={screen.searchControls}
        values={search}
        onChange={(field, v) => setSearch((prev) => ({ ...prev, [field]: v }))}
        comboItems={comboItems}
        onSubmit={queryMaster}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <section className="flex min-w-0 flex-col gap-2 lg:w-2/5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-gray-700">공정명 (마스터)</h2>
          <CrudToolbar
            onQuery={queryMaster}
            onAddRow={() =>
              master.addRow({ ProcSeq: 0, ProcName: "", Remark: "", FileSeq: 0, FileName: "" })
            }
            onDeleteRow={() => masterSel && master.toggleDelete(masterSel)}
            onSave={save}
            dirtyCount={master.dirtyRows.length + detail.dirtyRows.length}
            writeEnabled={WRITE_ENABLED}
          />
        </div>
        {loading && <p className="text-sm text-gray-400">조회 중…</p>}
        <EditableGrid
          columns={masterGridDef.columns}
          rows={master.rows}
          selectedKey={masterSel}
          onSelect={onMasterSelect}
          onRowDoubleClick={(k) => behaviors.requireDoubleClickToEdit && master.setEditing(k, true)}
          onCellChange={(k, f, v) => master.updateCell(k, f, v)}
          comboItems={comboItems}
        />
      </section>

      <section className="flex min-w-0 flex-col gap-2 lg:w-3/5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-gray-700">
            공정별 생산로케이션 (디테일)
            {selectedProcSeq > 0 ? ` — ProcSeq ${selectedProcSeq}` : " — 공정명 행을 선택하세요"}
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!WRITE_ENABLED || selectedProcSeq <= 0}
              className="h-8 rounded border border-gray-300 bg-white px-3 text-sm disabled:opacity-40"
              onClick={() =>
                selectedProcSeq > 0 &&
                detail.addRow({
                  ProcLocSeq: 0,
                  ProcSeq: String(selectedProcSeq),
                  ProcTypeSeq: 0,
                  LocSeq: 0,
                  IsDefault: "0",
                  ProcLocName: "",
                  ProcTypeName: "",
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
          onCellChange={(k, f, v) =>
            detail.updateCell(k, f, v, (d, ff, vv) => behaviors.applyDetailCellChange(d, ff, vv, lk))
          }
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

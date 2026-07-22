"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/base-location-proc-type.json";
import { MessageDialog } from "../../work-entry/_components/MessageDialog";
import CrudToolbar from "../../_meta-crud/CrudToolbar";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { getJson, getObject, postJson } from "../../_meta-crud/api";
import { LookupRow, ScreenColumn, ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import { locationProcTypeBehaviors as behaviors, CODEHELP_MAP, Lookups } from "./behaviors";

const screen = config as unknown as ScreenConfig;

const procRow = z.object({
  CompanySeq: z.number(),
  BizUnit: z.number(),
  BizUnitName: z.string().nullable(),
  ProcLocSeq: z.number(),
  ProcSeq: z.union([z.string(), z.number()]).nullable(),
  LocSeq: z.number(),
  ProcName: z.string().nullable(),
  ProcLocName: z.string().nullable(),
  IsDefault: z.string().nullable(),
  LastUserSeq: z.number().nullable(),
  LastDateTime: z.string().nullable(),
});

const lookupRow = z.object({ seq: z.number(), name: z.string() });
const lookupsSchema = z.object({
  procs: z.array(lookupRow),
  locations: z.array(lookupRow),
  bizUnits: z.array(lookupRow),
});

const WRITE_ENABLED = true; // 게이트는 백엔드가 최종 차단(403) — UI는 시도 허용, 실패 메시지 표출

export default function Client() {
  // 코드헬프 컬럼에 seqField 주입(엔진 Task 2가 이 필드로 seq를 직접 읽음)
  const columns: ScreenColumn[] = useMemo(
    () =>
      screen.grids[0].columns.map((c) =>
        CODEHELP_MAP[c.dataField] ? { ...c, seqField: CODEHELP_MAP[c.dataField].seqField } : c,
      ),
    [],
  );
  const { rows, load, addRow, updateCell, toggleDelete, setEditing, dirtyRows } =
    useCrudGrid("LocSeq");
  const [search, setSearch] = useState<Record<string, string>>({
    ProcName: "",
    ProcLocName: "",
    BizUnitName: "",
  });
  const [lk, setLk] = useState<Lookups>({ procs: [], locations: [], bizUnits: [] });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // 조회조건/그리드 공용 comboItems: codeHelpConst → {seq,name}[]
  const comboItems = useMemo(
    () =>
      ({ 2000136: lk.procs, 2000140: lk.locations, 10003: lk.bizUnits }) as Record<
        number,
        LookupRow[]
      >,
    [lk],
  );

  useEffect(() => {
    // lookups는 { success, data:{procs,locations,bizUnits} }(객체) → getObject 언랩
    getObject<Lookups>(
      "/api/pop/base/location-proc-type/lookups",
      lookupsSchema as unknown as z.ZodType<Lookups>,
    )
      .then(setLk)
      .catch((e: Error) => setMessage(`콤보 로드 실패: ${e.message}`));
  }, []);

  const query = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        procSeq: search.ProcName || "0",
        procLocSeq: search.ProcLocName || "0",
        bizUnit: search.BizUnitName || "0",
      });
      const data = await getJson(
        `/api/pop/base/location-proc-type/list?${qs.toString()}`,
        procRow,
      );
      load(data as unknown as Record<string, unknown>[]);
      setSelectedKey(null);
    } catch (e) {
      setMessage(`조회 실패: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    const payload = dirtyRows.map((r) => ({
      WorkingTag: r.state,
      ProcLocSeq: Number(r.data.ProcLocSeq ?? 0),
      ProcSeq: String(r.data.ProcSeq ?? ""),
      ProcTypeSeq: 0,
      LocSeq: r.state === "A" ? 0 : Number(r.data.LocSeq),
      IsDefault: String(r.data.IsDefault ?? "").trim() === "1" ? "1" : "0",
      ProcName: String(r.data.ProcName ?? ""),
      ProcLocName: String(r.data.ProcLocName ?? ""),
    }));
    try {
      const result = await postJson("/api/pop/base/location-proc-type/save", { rows: payload });
      if (!result.ok) {
        const first = result.rows.find((row) => Number(row.Status ?? 0) !== 0);
        setMessage(`저장 실패: ${String(first?.Result ?? "체크 SP 거부")}`);
        return;
      }
      setMessage("저장되었습니다.");
      await query();
    } catch (e) {
      setMessage(`저장 실패: ${(e as Error).message}`);
    }
  };

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 p-6">
      <h1 className="text-[19px] font-bold tracking-tight text-[var(--pmx-ink)]">{screen.caption.replace("_evdm", "")}</h1>
      <SearchBar
        controls={screen.searchControls}
        values={search}
        onChange={(field, v) => setSearch((prev) => ({ ...prev, [field]: v }))}
        comboItems={comboItems}
        onSubmit={query}
      />
      <CrudToolbar
        onQuery={query}
        onAddRow={() =>
          addRow({
            ProcLocSeq: 0,
            ProcSeq: "",
            ProcTypeSeq: 0,
            LocSeq: 0,
            IsDefault: "0",
            ProcName: "",
            ProcLocName: "",
          })
        }
        onDeleteRow={() => selectedKey && toggleDelete(selectedKey)}
        onSave={save}
        dirtyCount={dirtyRows.length}
        writeEnabled={WRITE_ENABLED}
      />
      {loading && <p className="text-sm text-gray-400">조회 중…</p>}
      <EditableGrid
        columns={columns}
        rows={rows}
        selectedKey={selectedKey}
        onSelect={setSelectedKey}
        onRowDoubleClick={(key) => behaviors.requireDoubleClickToEdit && setEditing(key, true)}
        onCellChange={(key, field, value) =>
          updateCell(key, field, value, (data, f, v) => behaviors.applyCellChange(data, f, v, lk))
        }
        comboItems={comboItems}
      />
      <MessageDialog
        state={message ? { title: "POP 생산로케이션작업공정", message } : null}
        onClose={() => setMessage(null)}
      />
    </main>
  );
}

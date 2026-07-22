"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/base-location.json";
import { MessageDialog } from "../../work-entry/_components/MessageDialog";
import CrudToolbar from "../../_meta-crud/CrudToolbar";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { getJson, postJson } from "../../_meta-crud/api";
import { ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import { baseLocationBehaviors as behaviors } from "./behaviors";

const screen = config as unknown as ScreenConfig;

const locationRow = z.object({
  CompanySeq: z.number(),
  BizUnit: z.number(),
  BizUnitName: z.string().nullable(),
  ProcLocSeq: z.number(),
  ProcLocName: z.string().nullable(),
  LastUserSeq: z.number().nullable(),
  LastDateTime: z.string().nullable(),
});

const bizUnitRow = z.object({ BizUnit: z.number(), BizUnitName: z.string() });
type BizUnit = z.infer<typeof bizUnitRow>;

const WRITE_ENABLED = true; // 게이트는 백엔드가 최종 차단 — UI는 시도 허용, 403 메시지 표출

export default function Client() {
  const grid = screen.grids[0];
  const { rows, load, addRow, updateCell, toggleDelete, setEditing, dirtyRows } =
    useCrudGrid("ProcLocSeq");
  const [search, setSearch] = useState<Record<string, string>>({ ProcLocName: "", BizUnitName: "" });
  const [bizUnits, setBizUnits] = useState<BizUnit[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const comboItems = useMemo(
    () => ({ 10003: bizUnits.map((b) => ({ seq: b.BizUnit, name: b.BizUnitName })) }),
    [bizUnits],
  );

  useEffect(() => {
    getJson("/api/pop/base/location/biz-units", bizUnitRow)
      .then(setBizUnits)
      .catch((e: Error) => setMessage(`사업부문 콤보 로드 실패: ${e.message}`));
  }, []);

  const query = async () => {
    setLoading(true);
    try {
      const bizUnit = search.BizUnitName || "0"; // SearchSelect는 seq 문자열 보관
      const data = await getJson(
        `/api/pop/base/location/list?procLocName=${encodeURIComponent(search.ProcLocName ?? "")}&bizUnit=${encodeURIComponent(bizUnit)}`,
        locationRow,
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
      BizUnit: Number(r.data.BizUnit ?? 0),
      BizUnitName: String(r.data.BizUnitName ?? ""),
      ProcLocSeq: r.state === "A" ? 0 : Number(r.data.ProcLocSeq),
      ProcLocName: String(r.data.ProcLocName ?? ""),
    }));
    try {
      const result = await postJson("/api/pop/base/location/save", { rows: payload });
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
    <main className="mx-auto flex max-w-5xl flex-col gap-4 p-6">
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
        onAddRow={() => {
          const seq = search.BizUnitName;
          const hit = bizUnits.find((b) => String(b.BizUnit) === seq);
          addRow({
            BizUnit: hit?.BizUnit ?? bizUnits[0]?.BizUnit ?? 0,
            BizUnitName: hit?.BizUnitName ?? bizUnits[0]?.BizUnitName ?? "",
            ProcLocSeq: 0,
            ProcLocName: "",
          });
        }}
        onDeleteRow={() => selectedKey && toggleDelete(selectedKey)}
        onSave={save}
        dirtyCount={dirtyRows.length}
        writeEnabled={WRITE_ENABLED}
      />
      {loading && <p className="text-sm text-gray-400">조회 중…</p>}
      <EditableGrid
        columns={grid.columns}
        rows={rows}
        selectedKey={selectedKey}
        onSelect={setSelectedKey}
        onRowDoubleClick={(key) => behaviors.requireDoubleClickToEdit && setEditing(key, true)}
        onCellChange={(key, field, value) =>
          updateCell(key, field, value, (data, f, v) => behaviors.applyCellChange(data, f, v, bizUnits))
        }
        comboItems={comboItems}
      />
      <MessageDialog
        state={message ? { title: "POP 공정로케이션", message } : null}
        onClose={() => setMessage(null)}
      />
    </main>
  );
}

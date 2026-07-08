"use client";
import { useRef, useState } from "react";

export interface CrudRow {
  key: string; // 기존행: String(data[keyField]) / 신규행: `new-N`
  state: "" | "A" | "U" | "D";
  editing: boolean;
  data: Record<string, unknown>;
}

export type CellTransform = (
  data: Record<string, unknown>,
  field: string,
  value: unknown,
) => Record<string, unknown>;

export function useCrudGrid(keyField: string) {
  const [rows, setRows] = useState<CrudRow[]>([]);
  const newSeq = useRef(0);

  const load = (records: Record<string, unknown>[]) =>
    setRows(
      records.map((r) => ({
        key: String(r[keyField]),
        state: "" as const,
        editing: false,
        data: r,
      })),
    );

  const addRow = (defaults: Record<string, unknown>) => {
    newSeq.current += 1;
    setRows((prev) => [
      ...prev,
      { key: `new-${newSeq.current}`, state: "A", editing: true, data: defaults },
    ]);
  };

  const updateCell = (key: string, field: string, value: unknown, transform?: CellTransform) =>
    setRows((prev) =>
      prev.map((r) => {
        if (r.key !== key) return r;
        const data = transform ? transform(r.data, field, value) : { ...r.data, [field]: value };
        return { ...r, state: r.state === "A" ? "A" : "U", data };
      }),
    );

  const toggleDelete = (key: string) =>
    setRows((prev) =>
      prev.flatMap((r) => {
        if (r.key !== key) return [r];
        if (r.state === "A") return []; // 미저장 신규행은 즉시 제거
        return [{ ...r, state: r.state === "D" ? ("" as const) : ("D" as const) }];
      }),
    );

  const setEditing = (key: string, editing: boolean) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, editing } : r)));

  const dirtyRows = rows.filter((r) => r.state !== "");

  return { rows, load, addRow, updateCell, toggleDelete, setEditing, dirtyRows };
}

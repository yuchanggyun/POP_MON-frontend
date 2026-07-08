"use client";
import { GroupBox } from "../work-entry/_components/GroupBox";
import { SearchSelect } from "../_shared/SearchSelect";
import { SearchControl } from "./types";

interface ComboItem {
  seq: number;
  name: string;
}

interface Props {
  controls: SearchControl[];
  values: Record<string, string>;
  onChange: (field: string, value: string) => void;
  comboItems: Record<number, ComboItem[]>; // codeHelpConst → 콤보 항목
  onSubmit: () => void;
}

export default function SearchBar({ controls, values, onChange, comboItems, onSubmit }: Props) {
  const visible = controls.filter(
    (c) => c.widget === "text" || c.widget === "codehelp" || c.widget === "date",
  );
  return (
    <GroupBox title="조회조건">
      <form
        className="flex flex-wrap items-end gap-3 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {visible.map((c) => (
          <label key={c.name} className="flex flex-col gap-1 text-xs text-gray-600">
            {c.caption}
            {c.widget === "codehelp" ? (
              // SearchSelect(원본): value:number(0=전체) / onChange(seq:number) / placeholder 필수.
              // 폼 값은 string 계약 유지 → seq 0(미선택)=빈 문자열로 왕복 매핑.
              <SearchSelect
                items={comboItems[c.codeHelpConst] ?? []}
                value={Number(values[c.dataField]) || 0}
                onChange={(seq: number) => onChange(c.dataField, seq === 0 ? "" : String(seq))}
                placeholder={c.caption}
              />
            ) : (
              <input
                type={c.widget === "date" ? "date" : "text"}
                maxLength={c.maxLength > 0 ? c.maxLength : undefined}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
                value={values[c.dataField] ?? ""}
                onChange={(e) => onChange(c.dataField, e.target.value)}
              />
            )}
          </label>
        ))}
        <button
          type="submit"
          className="h-8 rounded bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
        >
          조회
        </button>
      </form>
    </GroupBox>
  );
}

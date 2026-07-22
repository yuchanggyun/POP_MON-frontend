"use client";
// 조회조건 바 — "Steelworks Console" 재정비: 라벨 상단 고정, 30px 통일 컨트롤,
// 페트롤 포커스 링, 조회 버튼 프라이머리. (2026-07-22 UI 전면 재정비)
import "./meta-theme.css";
import { MetaPanel } from "./MetaPanel";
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
    <MetaPanel title="조회조건">
      <form
        className="flex flex-wrap items-end gap-x-4 gap-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {visible.map((c) => (
          <label key={c.name} className="flex flex-col gap-1">
            <span className="pmx-label">{c.caption}</span>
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
                className="pmx-control w-[160px]"
                value={values[c.dataField] ?? ""}
                onChange={(e) => onChange(c.dataField, e.target.value)}
              />
            )}
          </label>
        ))}
        <button type="submit" className="pmx-btn pmx-btn-primary px-4">
          <span aria-hidden className="text-[14px] leading-none">⌕</span>
          조회
        </button>
        <span className="pb-1 text-[11px] text-[var(--pmx-faint)]">Enter로도 조회됩니다</span>
      </form>
    </MetaPanel>
  );
}

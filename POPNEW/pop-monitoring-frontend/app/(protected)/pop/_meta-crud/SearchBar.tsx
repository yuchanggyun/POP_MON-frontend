"use client";
// 조회조건 바 — "Steelworks Console" 재정비: 라벨 상단 고정, 30px 통일 컨트롤,
// 페트롤 포커스 링, 조회 버튼 프라이머리. (2026-07-22 UI 전면 재정비)
// [2026-09-03] autoSubmit(opt-in): 조건이 바뀌면 디바운스 후 onSubmit 자동 호출. 기본 OFF라 기존 9화면 무영향.
//   autoSubmitPaused=true 면 자동 호출을 멈추고 autoSubmitHint 문구만 보여준다(편집 중 행 손실 방지 — 화면5).
import "./meta-theme.css";
import { useEffect, useRef } from "react";
import { MetaPanel } from "./MetaPanel";
import { SearchSelect } from "../_shared/SearchSelect";
import { createDebounced, type Debounced } from "./debounce";
import { SearchControl } from "./types";

const AUTO_SUBMIT_DELAY_MS = 350;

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
  /** 조건 변경 시 디바운스(350ms) 후 onSubmit 자동 호출. 기본 false. */
  autoSubmit?: boolean;
  /** true 면 자동 호출 정지(수동 조회·Enter 는 그대로). */
  autoSubmitPaused?: boolean;
  /** 정지 상태에서 보여줄 안내 문구. */
  autoSubmitHint?: string;
}

export default function SearchBar({
  controls,
  values,
  onChange,
  comboItems,
  onSubmit,
  autoSubmit = false,
  autoSubmitPaused = false,
  autoSubmitHint,
}: Props) {
  const visible = controls.filter(
    (c) => c.widget === "text" || c.widget === "codehelp" || c.widget === "date",
  );

  // 디바운스가 발화하는 시점의 최신 onSubmit 을 부른다 — 호출 예약 시점의 렌더는 아직 이전 조건값을
  // 닫고 있어(setState 비동기) 그대로 캡처하면 한 글자 늦은 조건으로 조회된다.
  // ref 갱신·생성은 렌더 밖(effect/핸들러)에서만 한다(react-hooks/refs).
  const latestSubmit = useRef(onSubmit);
  useEffect(() => {
    latestSubmit.current = onSubmit;
  });
  const debouncedRef = useRef<Debounced | null>(null);
  const getDebounced = (): Debounced => {
    if (!debouncedRef.current) {
      debouncedRef.current = createDebounced(() => latestSubmit.current(), AUTO_SUBMIT_DELAY_MS);
    }
    return debouncedRef.current;
  };
  useEffect(() => () => debouncedRef.current?.cancel(), []);

  const change = (field: string, value: string) => {
    onChange(field, value);
    if (autoSubmit && !autoSubmitPaused) getDebounced().call();
  };
  const submitNow = () => {
    debouncedRef.current?.cancel();
    onSubmit();
  };
  return (
    <MetaPanel title="조회조건">
      <form
        className="flex flex-wrap items-end gap-x-4 gap-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          submitNow();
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
                onChange={(seq: number) => change(c.dataField, seq === 0 ? "" : String(seq))}
                placeholder={c.caption}
              />
            ) : (
              <input
                type={c.widget === "date" ? "date" : "text"}
                maxLength={c.maxLength > 0 ? c.maxLength : undefined}
                className="pmx-control w-[160px]"
                value={values[c.dataField] ?? ""}
                onChange={(e) => change(c.dataField, e.target.value)}
              />
            )}
          </label>
        ))}
        <button type="submit" className="pmx-btn pmx-btn-primary px-4">
          <span aria-hidden className="text-[14px] leading-none">⌕</span>
          조회
        </button>
        {autoSubmit && autoSubmitPaused && autoSubmitHint ? (
          <span className="pb-1 text-[11px] font-semibold text-[var(--pmx-amber)]">{autoSubmitHint}</span>
        ) : (
          <span className="pb-1 text-[11px] text-[var(--pmx-faint)]">
            {autoSubmit ? "입력하면 자동 조회 · Enter는 즉시" : "Enter로도 조회됩니다"}
          </span>
        )}
      </form>
    </MetaPanel>
  );
}

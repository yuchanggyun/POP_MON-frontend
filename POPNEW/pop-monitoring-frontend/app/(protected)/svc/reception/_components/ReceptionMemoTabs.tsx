"use client";
// app/(protected)/svc/reception/_components/ReceptionMemoTabs.tsx
// 서비스접수(2000040) 메모탭 — R2. 탭 스트립 + 단일 textarea (controlled).
//
// 원칙(설계 §1.1/§1.2 / 태스크 R2):
//   - 순수 textarea (코드값 아님). 값은 상위(ReceptionMasterForm) 폼 상태로 controlled.
//   - 글자수 제한은 운영 컬럼 실측 없이 넣지 않는다(제한 미표기 = 무제한, 후속).
//   - 탭 라벨/필드만 파라미터화 → 마스터 메모(3) / 신품교체 메모(4) 재사용.
//   - 접근성: role=tablist/tab/tabpanel + aria-selected/controls/labelledby.
import { useId, useState } from "react";

export type MemoTab = { key: string; label: string };

interface Props {
  /** 탭 정의(키=상위 폼 컬럼명, 라벨=화면 표기) */
  tabs: MemoTab[];
  /** 키 → 현재 값 (controlled) */
  values: Record<string, string>;
  /** 값 변경 콜백 (key, value) — 상위가 폼 상태에 반영 */
  onChange: (key: string, value: string) => void;
  /** tablist 접근성 라벨 */
  ariaLabel: string;
}

const TEXTAREA_CLS =
  "min-h-[110px] w-full resize-y rounded-b-[3px] rounded-tr-[3px] border border-[#c3cedb] bg-white px-2.5 py-2 text-[13px] leading-[1.5] text-[#1c2b3a] outline-none focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15";

export default function ReceptionMemoTabs({ tabs, values, onChange, ariaLabel }: Props) {
  const baseId = useId();
  const [active, setActive] = useState<string>(tabs[0]?.key ?? "");

  // 상위에서 탭 목록이 바뀌어 active 가 유효하지 않으면 첫 탭으로 폴백(무결성)
  const activeKey = tabs.some((t) => t.key === active) ? active : (tabs[0]?.key ?? "");

  if (tabs.length === 0) return null;

  const tabId = (k: string) => `${baseId}-tab-${k}`;
  const panelId = (k: string) => `${baseId}-panel-${k}`;

  return (
    <div>
      <div role="tablist" aria-label={ariaLabel} className="flex flex-wrap gap-1">
        {tabs.map((t) => {
          const selected = t.key === activeKey;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={tabId(t.key)}
              aria-selected={selected}
              aria-controls={panelId(t.key)}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(t.key)}
              className={
                "rounded-t-[3px] border border-b-0 px-3 py-1.5 text-[12px] font-bold " +
                (selected
                  ? "border-[#c3cedb] bg-white text-[#1e5fb4]"
                  : "border-[#d8e0e9] bg-[#eef3f8] text-[#5b6b7c] hover:text-[#26324a]")
              }
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {tabs.map((t) => (
        <div
          key={t.key}
          role="tabpanel"
          id={panelId(t.key)}
          aria-labelledby={tabId(t.key)}
          hidden={t.key !== activeKey}
        >
          {t.key === activeKey && (
            <textarea
              className={TEXTAREA_CLS}
              value={values[t.key] ?? ""}
              onChange={(e) => onChange(t.key, e.target.value)}
              placeholder={t.label}
            />
          )}
        </div>
      ))}
    </div>
  );
}

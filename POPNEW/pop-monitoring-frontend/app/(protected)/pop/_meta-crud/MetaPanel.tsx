"use client";
// "Steelworks Console" 패널 — 2px 페트롤 상단선 + 섹션 라벨 + 우측 액션 슬롯.
// GroupBox(work-entry 공유)를 건드리지 않기 위한 메타 화면군 전용 컨테이너.
import "./meta-theme.css";
import { ReactNode } from "react";

export function MetaPanel({
  title,
  actions,
  children,
  className = "",
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-[4px] border border-[var(--pmx-line)] border-t-2 border-t-[var(--pmx-primary)] bg-[var(--pmx-surface)] shadow-[0_1px_2px_rgba(24,32,43,0.05)] ${className}`}
    >
      <header className="flex min-h-[38px] items-center justify-between gap-3 border-b border-[var(--pmx-line)] px-3">
        <h2 className="pmx-section">{title}</h2>
        {actions ? <div className="flex items-center gap-2 py-1.5">{actions}</div> : null}
      </header>
      <div className="p-2.5">{children}</div>
    </section>
  );
}

export function MetaPageHeader({
  title,
  pgmSeq,
  subtitle,
}: {
  title: string;
  pgmSeq?: number | string;
  subtitle?: string;
}) {
  return (
    <header className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h1 className="text-[19px] font-bold tracking-tight text-[var(--pmx-ink)]">
        {title}
      </h1>
      {pgmSeq ? (
        <span className="rounded-[3px] border border-[var(--pmx-line-strong)] bg-[#eef2f5] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--pmx-muted)]">
          {pgmSeq}
        </span>
      ) : null}
      {subtitle ? (
        <p className="text-[12.5px] text-[var(--pmx-muted)]">{subtitle}</p>
      ) : null}
    </header>
  );
}

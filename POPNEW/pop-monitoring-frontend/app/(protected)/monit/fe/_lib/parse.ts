// app/(protected)/monit/fe/_lib/parse.ts

import type { FeCard, FeParsedCard, FeTodayRow } from "./types";
import { UNNAMED } from "./constants";

/** accent 원색을 텍스트용 다크 변형으로 (틴트 배경 위 대비 확보) */
export function darkenAccent(hex: string, factor = 0.72): string {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return hex;
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (shift: number) =>
    Math.round(((n >> shift) & 255) * factor)
      .toString(16)
      .padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/** 텍스트에서 작업자 이름 추출 (한글 이름 2-4자만) */
export function extractWorkers(text: string): string[] {
  if (!text) return [];

  const workers: string[] = [];
  const lines = String(text).split(/\r?\n/);

  lines.forEach((line) => {
    const workerMatch = line.match(/작업자\s*[:：]\s*(.+)/);
    if (workerMatch) {
      const names = workerMatch[1].split(/[,，]/);
      names.forEach((name) => {
        const cleanName = name.trim();
        if (
          cleanName.length >= 2 &&
          cleanName.length <= 4 &&
          /^[가-힣]+$/.test(cleanName)
        ) {
          workers.push(cleanName);
        }
      });
    }
  });

  return workers;
}

/** 카드 텍스트 파싱: 1줄=모델/호기, 2줄=공정명, 이후 작업인원/투입공수/작업자 */
export function parseCard(text: string): FeParsedCard | null {
  if (!text) return null;
  const raw = String(text).trim();
  if (raw.length < 5) return null;

  const lines = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  // 모델/호기: '/' 분리 (FE_COMMON 등 무절단 — 첫 세그먼트 전체를 모델로 사용)
  const slashParts = lines[0].split(/[/／⁄]/);
  const model = slashParts[0].trim();
  const serial =
    slashParts.length > 1 ? slashParts.slice(1).join("/").trim() : "";

  let procName = "";
  if (lines.length > 1 && !lines[1].match(/^(작업인원|투입공수|작업자)\s*[:：]/)) {
    procName = lines[1];
  }

  const mWorker = raw.match(/작업인원\s*[:：]?\s*(\d+)/);
  const mHours = raw.match(/투입공수\s*[:：]?\s*([0-9.]+)/);

  return {
    model,
    serial,
    procName,
    workers: mWorker ? mWorker[1] : "-",
    hours: mHours ? mHours[1] : "-",
    workerNames: extractWorkers(raw),
  };
}

/**
 * API row들에서 카드 추출 → 공정명별 그룹 Map
 * 컬럼(PROC_N)≠공정 1:1이므로 카드 2번째 줄(공정명) 기준으로 그룹핑한다.
 * 행번호 컬럼(PROC_15: "1","2") / 빈값 / NULL 스킵.
 */
export function groupCardsByProcName(
  rows: FeTodayRow[],
): Map<string, FeCard[]> {
  const byName = new Map<string, FeCard[]>();
  rows.forEach((row, ri) => {
    if (!row || typeof row !== "object") return;
    Object.entries(row).forEach(([key, value]) => {
      if (!/^PROC_\d+$/.test(key) || value == null) return;
      const text = String(value).trim();
      if (!text || /^\d+(\.\d+)?$/.test(text) || text.toUpperCase() === "NULL")
        return;
      const parsed = parseCard(text);
      if (!parsed) return;
      const name = parsed.procName || UNNAMED;
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name)!.push({ ...parsed, sourceKey: key, rowIndex: ri });
    });
  });
  return byName;
}

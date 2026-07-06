// app/(protected)/monit/at/_lib/parse.ts

import type { AtGridRow, AtParsedCard } from "./types";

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

/** 세부공정명 정규화: live의 AT_ 접두 제거 (daily/proc-status 대조 키) */
export function normalizeProcName(name: string): string {
  return name.trim().replace(/^AT_/, "");
}

/** 텍스트에서 작업자 이름 추출 (한글 이름 2-10자, 외국인 성명 포함) */
export function extractWorkers(text: string): string[] {
  if (!text) return [];

  const workers: string[] = [];
  const lines = String(text).split(/\r?\n/);

  lines.forEach((line) => {
    const workerMatch = line.match(/작업자\s*[:：]\s*(.+)/);
    if (!workerMatch) return;
    workerMatch[1].split(/[,，]/).forEach((name) => {
      const cleanName = name.trim();
      if (
        cleanName.length >= 2 &&
        cleanName.length <= 10 &&
        /^[가-힣]+$/.test(cleanName)
      ) {
        workers.push(cleanName);
      }
    });
  });

  return workers;
}

/**
 * AT 카드 텍스트 파싱 (실측 2026-07-06):
 * 1줄 = `모델 / 품번 / 품명` 3분할, 2줄 = 세부공정명(live는 AT_ 접두),
 * 이후 [시작시간(live만)] / 작업인원 / 투입공수 / 작업자.
 */
export function parseAtCard(text: string): AtParsedCard | null {
  if (!text) return null;
  const raw = String(text).trim();
  if (raw.length < 5) return null;

  const lines = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  const headParts = lines[0].split(/[/／⁄]/).map((s) => s.trim());
  const model = headParts[0] ?? "";
  const itemNo = headParts[1] ?? "";
  const itemName = headParts.length > 2 ? headParts.slice(2).join("/") : "";
  if (!model) return null;

  let rawProcName = "";
  if (
    lines.length > 1 &&
    !lines[1].match(/^(시작시간|작업인원|투입공수|작업자)\s*[:：]/)
  ) {
    rawProcName = lines[1];
  }

  const mStart = raw.match(/시작시간\s*[:：]?\s*([0-9\- :]+)/);
  const mWorker = raw.match(/작업인원\s*[:：]?\s*(\d+)/);
  const mHours = raw.match(/투입공수\s*[:：]?\s*([0-9.]+)/);

  return {
    model,
    itemNo,
    itemName,
    procName: normalizeProcName(rawProcName),
    rawProcName,
    startTime: mStart ? mStart[1].trim() : "",
    workers: mWorker ? mWorker[1] : "-",
    hours: mHours ? mHours[1] : "-",
    workerNames: extractWorkers(raw),
  };
}

/**
 * raw row 배열에서 카드 추출.
 * 행번호 컬럼(PROC_5: "1","2") / 빈값 / NULL 스킵 (FE 관용구 동일).
 */
export function collectCards(
  rows: AtGridRow[],
): { card: AtParsedCard; sourceKey: string }[] {
  const cards: { card: AtParsedCard; sourceKey: string }[] = [];
  rows.forEach((row, rowIndex) => {
    if (!row || typeof row !== "object") return;
    Object.entries(row).forEach(([key, value]) => {
      if (!/^PROC_\d+$/.test(key) || value == null) return;
      const text = String(value).trim();
      if (!text || /^\d+(\.\d+)?$/.test(text) || text.toUpperCase() === "NULL")
        return;
      const card = parseAtCard(text);
      if (!card) return;
      cards.push({ card, sourceKey: `${rowIndex}:${key}` });
    });
  });
  return cards;
}

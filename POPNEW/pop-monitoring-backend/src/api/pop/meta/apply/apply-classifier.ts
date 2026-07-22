/**
 * 재적용 스텝 분류기 — DB·Nest 의존 0 순수 함수. preview와 execute가 이 단일 함수를 공유한다.
 *
 * 규칙(스펙 §2.3-b + 브리프):
 * - 시작 판정 그룹 = (ProcTypeSeq, ProcSeq): 그룹 내 어느 Serl에든 실적(DailyWork)이 1건이라도 있으면
 *   그룹 전체를 시작(started)으로 간주(보수 규칙) → 전원 keep, 절대 삭제 대상에 넣지 않는다.
 * - 식별키 K = (TemplatProcNo, ProcTypeSeq, ProcTypeProcNo, ProcSeq)
 *   (TemplatePlan PK에서 TemplateSeq 제외 — 브리프의 3키보다 엄격해 모호 매칭이 없다)
 * - started → keep (새쪽 동일 K는 삽입 억제 — 중복 스텝 방지)
 * - K 매칭 + 미시작 → replace (구행 전부 삭제, 새행 1건 삽입)
 * - 새쪽만 → add / 구쪽만 + 미시작 → drop
 */

export interface ClassifierCurrentStep {
  poPProcSerl: number;
  templatProcNo: string;
  procTypeSeq: number;
  procTypeProcNo: string;
  procSeq: number;
  started: boolean;
}

export interface ClassifierNewStep {
  templatProcNo: string;
  procTypeSeq: number;
  procTypeProcNo: string;
  procSeq: number;
}

export interface StepClassification<C extends ClassifierCurrentStep, N extends ClassifierNewStep> {
  /** 시작 그룹 전체(불변 — 절대 건드리지 않는 행). */
  keep: C[];
  /** K 매칭 + 미시작: 구행(들) 삭제 후 새행 1건 삽입. */
  replace: { current: C[]; next: N }[];
  /** 새 템플릿에만 있는 스텝. */
  add: N[];
  /** 구쪽만 + 미시작: 삭제만. */
  drop: C[];
  /** 삭제 대상 = replace.current 평탄화 + drop (Serl 오름차순). */
  deleteRows: C[];
  /** 삽입 대상 = replace.next + add (템플릿 숫자 순서: TemplatProcNo→ProcTypeProcNo). */
  insertSteps: N[];
}

const identityKey = (s: {
  templatProcNo: string;
  procTypeSeq: number;
  procTypeProcNo: string;
  procSeq: number;
}): string =>
  `${s.templatProcNo.trim()}|${s.procTypeSeq}|${s.procTypeProcNo.trim()}|${s.procSeq}`;

const startGroupKey = (s: { procTypeSeq: number; procSeq: number }): string =>
  `${s.procTypeSeq}|${s.procSeq}`;

/** AllSave의 ORDER BY CONVERT(INT, …)와 동형 — 비숫자는 뒤로 보내고 문자열 비교로 폴백. */
function templateOrder(a: ClassifierNewStep, b: ClassifierNewStep): number {
  const na = Number(a.templatProcNo);
  const nb = Number(b.templatProcNo);
  const aNum = Number.isFinite(na);
  const bNum = Number.isFinite(nb);
  if (aNum && bNum && na !== nb) return na - nb;
  if (aNum !== bNum) return aNum ? -1 : 1;
  if (!aNum && a.templatProcNo !== b.templatProcNo) {
    return a.templatProcNo < b.templatProcNo ? -1 : 1;
  }
  const pa = Number(a.procTypeProcNo);
  const pb = Number(b.procTypeProcNo);
  if (Number.isFinite(pa) && Number.isFinite(pb)) return pa - pb;
  return a.procTypeProcNo < b.procTypeProcNo ? -1 : 1;
}

export function classifySteps<C extends ClassifierCurrentStep, N extends ClassifierNewStep>(
  current: readonly C[],
  next: readonly N[],
): StepClassification<C, N> {
  // 새쪽 식별키 중복 = 모호 매칭 → 즉시 거부(조용한 덮어쓰기 금지)
  const nextByK = new Map<string, N>();
  for (const n of next) {
    const k = identityKey(n);
    if (nextByK.has(k)) {
      throw new Error(`새 템플릿에 동일 식별키 스텝이 중복됩니다: ${k}`);
    }
    nextByK.set(k, n);
  }

  // 보수 규칙: (ProcTypeSeq, ProcSeq) 그룹에 실적 1건이면 그룹 전체 started
  const startedGroups = new Set<string>();
  for (const c of current) {
    if (c.started) startedGroups.add(startGroupKey(c));
  }
  const effStarted = (c: C): boolean => startedGroups.has(startGroupKey(c));

  const keep: C[] = [];
  const drop: C[] = [];
  const replaceByK = new Map<string, C[]>();
  const startedKs = new Set<string>();

  for (const c of current) {
    if (effStarted(c)) {
      keep.push(c);
      startedKs.add(identityKey(c));
      continue;
    }
    const k = identityKey(c);
    if (nextByK.has(k)) {
      const list = replaceByK.get(k);
      if (list) list.push(c);
      else replaceByK.set(k, [c]);
    } else {
      drop.push(c);
    }
  }

  const sortedNext = [...next].sort(templateOrder);
  const replace: { current: C[]; next: N }[] = [];
  const add: N[] = [];
  const insertSteps: N[] = [];
  for (const n of sortedNext) {
    const k = identityKey(n);
    const matched = replaceByK.get(k);
    if (matched) {
      replace.push({ current: matched, next: n });
      insertSteps.push(n);
    } else if (startedKs.has(k)) {
      // 시작 그룹이 이미 보유한 스텝 — 삽입하면 중복이므로 억제(keep이 담당)
    } else {
      add.push(n);
      insertSteps.push(n);
    }
  }

  const bySerl = (a: C, b: C): number => a.poPProcSerl - b.poPProcSerl;
  const deleteRows = [...replace.flatMap((r) => r.current), ...drop].sort(bySerl);
  keep.sort(bySerl);
  drop.sort(bySerl);

  return { keep, replace, add, drop, deleteRows, insertSteps };
}

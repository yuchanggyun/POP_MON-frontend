// app/(protected)/pop/meta/template-studio/behaviors.ts
// 스튜디오(Task 4 API) 프론트 로컬 타입 미러 + 상태 배지 매핑 + 위반 메시지 렌더 유틸.
// Task 1 RuleViolation은 백엔드 전용 패키지(../../rules/template-rules)라 프론트에서 직접 import
// 불가 — 필드 형태만 이 파일에 미러한다(studio.dto.ts / template-rules.ts 실측 기준, 추측 금지).

/** studio.dto.ts StudioTemplateVersionEntry 미러 */
export interface StudioTemplateVersionEntry {
  templateSeq: number;
  templateName: string;
  version: number;
  status: string; // 'D'|'A'|'R' 실측 — DB엔 string 컬럼이라 백엔드도 literal union 강제 안 함
  sourceSeq: number | null;
  planCount: number;
  startedPlanCount: number;
}

/** studio.dto.ts StudioTemplateGroup 미러 — versions는 백엔드가 Version DESC 정렬해 반환 */
export interface StudioTemplateGroup {
  rootSeq: number;
  latestVersion: number;
  versions: StudioTemplateVersionEntry[];
}

/** template-rules.ts RuleViolation 미러 */
export interface RuleViolation {
  rule: "R1" | "R2";
  row: number;
  message: string;
}

/** studio.dto.ts StudioDetailResult 미러 — items/schedule은 화면5/6 SP 원본 컬럼을 그대로 통과시키는
 *  동적 레코드라 프론트도 Record<string, unknown>으로 받는다(강타입은 SP 스키마 변경에 취약). */
export interface StudioDetailResult {
  items: Record<string, unknown>[];
  schedule: Record<string, unknown>[];
  violations: RuleViolation[];
}

/** studio.dto.ts StudioReviseResult 미러 */
export interface StudioReviseResult {
  newTemplateSeq: number;
  version: number;
}

/** studio.dto.ts PredecessorAction 미러 — 기본값 없음(§5.2), 다이얼로그는 null로 시작해야 한다. */
export type PredecessorAction = "keep" | "retire";

export interface ReviseRequestBody {
  note: string | null;
  predecessorAction: PredecessorAction;
}

/** 상태 배지: D=초안/A=활성/R=폐기 (brief §UI요구사항 고정 매핑)
 *  Steelworks Console 토큰: D=info(파랑) · A=pmx-chip-new(페트롤) · R=neutral(회색 아웃라인). */
export const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  D: { label: "초안", cls: "pmx-chip pmx-chip-info" },
  A: { label: "활성", cls: "pmx-chip pmx-chip-new" },
  R: { label: "폐기", cls: "pmx-chip pmx-chip-neutral" },
};

const UNKNOWN_STATUS_BADGE = { label: "?", cls: "pmx-chip pmx-chip-neutral" };

export function statusBadge(status: string): { label: string; cls: string } {
  return STATUS_BADGE[status] ?? UNKNOWN_STATUS_BADGE;
}

/** 사용 배지 문구: planCount/startedPlanCount(§UI요구사항). */
export function formatUsage(entry: StudioTemplateVersionEntry): string {
  return `사용 ${entry.planCount} · 진행 ${entry.startedPlanCount}`;
}

/** 위반 메시지 1줄 렌더 — [R1] 행3: message (row=0은 행 특정 불가 전역 위반, "전체"로 표기). */
export function renderViolation(v: RuleViolation): string {
  const rowLabel = v.row > 0 ? `행${v.row}` : "전체";
  return `[${v.rule}] ${rowLabel}: ${v.message}`;
}

/** 그리드가 IsLastProc(nchar 패딩 '0'/'1') 표시에 공유하는 trim 판정 — template-rules.ts isFinalRow 동형. */
export function isLastProcLabel(v: unknown): string {
  return String(v ?? "").trim() === "1" ? "최종" : "";
}

/** 계보 그룹에서 기본 노출 버전 선택: 활성(A) 우선, 없으면 최신(versions[0], 백엔드가 이미 DESC 정렬). */
export function defaultVisibleVersion(
  group: StudioTemplateGroup,
): StudioTemplateVersionEntry | undefined {
  return group.versions.find((v) => v.status === "A") ?? group.versions[0];
}

/** 입력 상한 — 운영 .206 실측(2026-09-03 10:06): TemplateName nvarchar(100)·봉투 NVARCHAR(200) → min 100,
 *  RevisionNote nvarchar(400). 초과분은 OPENXML이 조용히 절단하므로 입력 단계에서 막는다. */
export const TEMPLATE_NAME_MAX = 100;
export const REVISION_NOTE_MAX = 400;

const norm = (s: string): string => s.trim().toLocaleLowerCase();

/** ERP 사용자는 조회조건에 `%`·`*` 와일드카드를 습관적으로 넣는다 — 부분일치 필터라 제거해도 의미가 같다. */
const stripWildcards = (s: string): string => s.replace(/[%*]/g, "");

/** 계보 필터 — 키워드 공백이면 원본 배열 그대로. 계보 안 어떤 버전 이름이든 부분일치하면 계보 전체 유지
 *  (개정판은 `[vN]` 접미로 이름이 달라지므로 버전 단위가 아니라 계보 단위로 판정). */
export function filterGroups(groups: StudioTemplateGroup[], keyword: string): StudioTemplateGroup[] {
  const k = norm(stripWildcards(keyword));
  if (k === "") return groups;
  return groups.filter((g) => g.versions.some((v) => norm(v.templateName).includes(k)));
}

/** 복제 다이얼로그 기본 이름 — 원본명(접미 포함 그대로) + " (복제)". */
export function defaultCloneName(name: string): string {
  return `${name} (복제)`;
}

/** 이름 중복 사전 판정(UX 선차단) — 최종 판정은 화면5 Check SP(evdm_SPDPOPProcTemplateCheck, 메시지 6). */
export function isDuplicateName(groups: StudioTemplateGroup[], name: string): boolean {
  const n = norm(name);
  if (n === "") return false;
  return groups.some((g) => g.versions.some((v) => norm(v.templateName) === n));
}

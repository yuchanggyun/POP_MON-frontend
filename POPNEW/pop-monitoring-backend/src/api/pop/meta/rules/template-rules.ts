/**
 * POP 공정 템플릿 규칙 R1/R2 순수 함수 모듈.
 * 서버(evdm_SPDPOPProcTemplateCheck)가 막지 않는 공백을 웹이 선제 차단하는 단일 원본.
 * DB·Nest 의존 0 — 스튜디오 서비스/프론트 검증 패널이 그대로 공유한다.
 */

export interface RuleViolation {
  rule: 'R1' | 'R2';
  row: number;
  message: string;
}

export interface TemplateItemRow {
  ProcNo: number;
  ToProcNo: number;
  IsLastProc: string;
}

export interface TemplateScheduleRow {
  WorkStrDay: string;
  WorkEndDay: string;
  WorkerQty: number | null;
}

const DAY_OFFSET_RE = /^[1-9][0-9]*$/;
const VERSION_SUFFIX_RE = / \[v\d+\]$/;

/** IsLastProc는 DB에서 nchar(200) 패딩('0'/'1' + 공백)으로 온다 — trim 비교 필수 */
function isFinalRow(isLastProc: string): boolean {
  return String(isLastProc).trim() === '1';
}

function isValidDayOffset(v: string): boolean {
  return v === '' || DAY_OFFSET_RE.test(v);
}

/**
 * R1: 공정 체인 무결성.
 * [2026-07-22 재정의 — 사용자 도메인 정정 + .206 전수 실측 근거]
 * 실측(EVDM_TPDPOPProcTypeItem 700행 전량 + EVDM_TPDPOPTemplateItem 735행 전량):
 *   - IsLastProc='1' 행은 228/228(ProcTypeItem)·40/40(TemplateItem 템플릿 단위) 전량 자기참조(ToProcNo=ProcNo).
 *     즉 자기참조는 "체인 종료"를 표현하는 정상 컨벤션이며 최종행에서는 필수다.
 *   - TemplateItem 비최종행에서도 자기참조 70건 존재 — 템플릿당 IsLastProc='1'은 정확히 1개만 허용되므로,
 *     병렬 분기의 종단(더 이상 다음 공정이 없는 가지)은 비최종행이어도 자기참조로 "후속 없음"을 표현한다.
 *     따라서 자기참조 자체는 어떤 행에서도 위반이 아니다.
 *   - Fan-in(여러 선행공정이 동일 ToProcNo를 가리킴)은 30개 그룹에서 정상 관측 — 위반 아님(합류 지점).
 *   - ToProcNo=0인 행은 0건 — "최종행은 0 허용" 컨벤션은 실측과 불일치하므로 폐기, 0도 일반 값으로 취급.
 *   - 진짜 결함은 ToProcNo가 자기 자신도 아니고 집합 내 어떤 ProcNo도 아닌 "미실존 참조"(댕글링) 4건뿐.
 *
 * 규칙:
 * - IsLastProc='1'인 최종행이 정확히 1개(0개/2개 이상 위반)
 * - 모든 행의 ToProcNo는 (a) 자기 자신의 ProcNo(종단) 또는 (b) 항목 집합 내 실재하는 ProcNo(fan-in 포함, 정상) 중 하나여야 함
 * - 최종행(IsLastProc='1')은 반드시 자기참조여야 함(실측 100% 일치) — 다른 곳을 가리키면 위반
 */
export function validateItems(items: readonly TemplateItemRow[]): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const procNoSet = new Set(items.map((item) => item.ProcNo));
  const finalRowNumbers: number[] = [];

  items.forEach((item, idx) => {
    const row = idx + 1;
    const isFinal = isFinalRow(item.IsLastProc);
    if (isFinal) finalRowNumbers.push(row);

    const isSelfRef = item.ToProcNo === item.ProcNo;

    if (!isSelfRef && !procNoSet.has(item.ToProcNo)) {
      violations.push({
        rule: 'R1',
        row,
        message: `후속공정순서(ToProcNo=${item.ToProcNo})가 존재하지 않는 공정순서를 참조합니다`,
      });
    }

    if (isFinal && !isSelfRef) {
      violations.push({
        rule: 'R1',
        row,
        message: `최종공정은 후속공정이 자기 자신이어야 합니다 (ToProcNo=${item.ToProcNo} ≠ ProcNo=${item.ProcNo})`,
      });
    }
  });

  if (finalRowNumbers.length === 0) {
    violations.push({
      rule: 'R1',
      row: 0,
      message: '최종 공정(IsLastProc=1)이 없습니다 (정확히 1개 필요)',
    });
  } else if (finalRowNumbers.length > 1) {
    finalRowNumbers.forEach((row) => {
      violations.push({
        rule: 'R1',
        row,
        message: `최종 공정(IsLastProc=1)이 ${finalRowNumbers.length}개입니다 (정확히 1개 필요)`,
      });
    });
  }

  return violations;
}

/**
 * R2: 공정 일정 무결성.
 * - WorkStrDay/WorkEndDay는 빈값 또는 양의 정수 문자열(`n일차` 오프셋)
 * - 둘 다 값이 있으면 WorkEndDay >= WorkStrDay
 * - WorkerQty는 null 또는 0 또는 양수 (0=인원 미지정 관행, 실측 729/2306 EVDM_TPDPOPTemplatePlan)
 */
export function validateSchedule(rows: readonly TemplateScheduleRow[]): RuleViolation[] {
  const violations: RuleViolation[] = [];

  rows.forEach((row, idx) => {
    const rowNum = idx + 1;
    const strValid = isValidDayOffset(row.WorkStrDay);
    const endValid = isValidDayOffset(row.WorkEndDay);

    if (!strValid) {
      violations.push({
        rule: 'R2',
        row: rowNum,
        message: `WorkStrDay(${row.WorkStrDay})는 빈값 또는 양의 정수 문자열이어야 합니다`,
      });
    }
    if (!endValid) {
      violations.push({
        rule: 'R2',
        row: rowNum,
        message: `WorkEndDay(${row.WorkEndDay})는 빈값 또는 양의 정수 문자열이어야 합니다`,
      });
    }

    if (strValid && endValid && row.WorkStrDay !== '' && row.WorkEndDay !== ''
      && Number(row.WorkEndDay) < Number(row.WorkStrDay)) {
      violations.push({
        rule: 'R2',
        row: rowNum,
        message: `WorkEndDay(${row.WorkEndDay})가 WorkStrDay(${row.WorkStrDay})보다 작습니다 (End>=Str 필요)`,
      });
    }

    // WorkerQty는 음수만 위반. 0과 null은 유효함(인원 미지정 관행)
    if (row.WorkerQty !== null && row.WorkerQty < 0) {
      violations.push({
        rule: 'R2',
        row: rowNum,
        message: `작업인원수는 음수가 될 수 없습니다`,
      });
    }
  });

  return violations;
}

/**
 * 복제본 이름에 `[vN]` 버전 접미를 부여한다.
 * 화면5(evdm_SPDPOPProcTemplateCheck)가 TemplateName 중복을 차단하므로 필요.
 * 기존 `[vN]` 접미가 있으면 제거 후 새 버전으로 재부여한다.
 */
export function versionedName(baseName: string, version: number): string {
  const stripped = baseName.replace(VERSION_SUFFIX_RE, '');
  return `${stripped} [v${version}]`;
}

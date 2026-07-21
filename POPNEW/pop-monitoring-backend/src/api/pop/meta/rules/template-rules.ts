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
 * - IsLastProc='1'인 최종행이 정확히 1개
 * - 비최종행의 ToProcNo는 0보다 크고 항목 집합 내 실재하는 ProcNo를 참조
 * - 최종행의 ToProcNo는 0 허용(체인 종료)
 * - 어떤 행이든 ToProcNo가 자기 자신의 ProcNo와 같으면 자기참조 위반
 */
export function validateItems(items: readonly TemplateItemRow[]): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const procNoSet = new Set(items.map((item) => item.ProcNo));
  const finalRowNumbers: number[] = [];

  items.forEach((item, idx) => {
    const row = idx + 1;
    const isFinal = isFinalRow(item.IsLastProc);
    if (isFinal) finalRowNumbers.push(row);

    if (item.ToProcNo === item.ProcNo) {
      violations.push({
        rule: 'R1',
        row,
        message: `ToProcNo(${item.ToProcNo})가 자기 자신(ProcNo=${item.ProcNo})을 참조합니다 (자기참조 금지)`,
      });
      return;
    }

    if (isFinal) {
      if (item.ToProcNo !== 0 && !procNoSet.has(item.ToProcNo)) {
        violations.push({
          rule: 'R1',
          row,
          message: `ToProcNo(${item.ToProcNo})가 실재하는 ProcNo를 참조하지 않습니다`,
        });
      }
    } else if (item.ToProcNo <= 0 || !procNoSet.has(item.ToProcNo)) {
      violations.push({
        rule: 'R1',
        row,
        message: `ToProcNo(${item.ToProcNo})가 실재하는 ProcNo를 참조하지 않습니다 (0 허용은 최종행만)`,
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
 * - WorkerQty는 null 또는 양수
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

    if (row.WorkerQty !== null && row.WorkerQty <= 0) {
      violations.push({
        rule: 'R2',
        row: rowNum,
        message: `WorkerQty(${row.WorkerQty})는 null 또는 양수여야 합니다`,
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

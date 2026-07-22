import { validateItems, validateSchedule, versionedName } from './template-rules';

describe('validateItems (R1)', () => {
  // [2026-07-22 재정의] 자기참조=종단 정상 컨벤션(실측 228/228·40/40). 위반=미실존 참조·최종플래그 개수·최종 비자기참조.
  it('위반: 최종행(IsLastProc=1) 0개', () => {
    const violations = validateItems([
      { ProcNo: 1, ToProcNo: 2, IsLastProc: '0' },
      { ProcNo: 2, ToProcNo: 2, IsLastProc: '0' },
    ]);
    expect(violations.some((v) => v.rule === 'R1' && /최종/.test(v.message))).toBe(true);
  });

  it('위반: 최종행(IsLastProc=1) 2개 이상', () => {
    const violations = validateItems([
      { ProcNo: 1, ToProcNo: 1, IsLastProc: '1' },
      { ProcNo: 2, ToProcNo: 2, IsLastProc: '1' },
    ]);
    expect(violations.filter((v) => v.rule === 'R1' && /최종/.test(v.message)).length).toBeGreaterThan(0);
  });

  it('위반: ToProcNo가 자기 자신도 아니고 집합 내 실재하지도 않는 ProcNo를 참조(댕글링)', () => {
    const violations = validateItems([
      { ProcNo: 1, ToProcNo: 99, IsLastProc: '0' },
      { ProcNo: 2, ToProcNo: 2, IsLastProc: '1' },
    ]);
    expect(violations).toContainEqual(
      expect.objectContaining({ rule: 'R1', row: 1, message: expect.stringContaining('99') }),
    );
  });

  it('위반: 최종행(IsLastProc=1)이 자기참조가 아니라 다른 공정을 가리킴', () => {
    const violations = validateItems([
      { ProcNo: 1, ToProcNo: 2, IsLastProc: '0' },
      { ProcNo: 2, ToProcNo: 1, IsLastProc: '1' },
    ]);
    expect(violations).toContainEqual(
      expect.objectContaining({ rule: 'R1', row: 2, message: expect.stringContaining('최종공정') }),
    );
  });

  it('통과: 비최종행의 자기참조는 위반이 아님(병렬 분기 종단 컨벤션)', () => {
    const violations = validateItems([
      { ProcNo: 1, ToProcNo: 2, IsLastProc: '0' },
      { ProcNo: 2, ToProcNo: 3, IsLastProc: '0' },
      { ProcNo: 3, ToProcNo: 3, IsLastProc: '1' },
      { ProcNo: 4, ToProcNo: 4, IsLastProc: '0' },
    ]);
    expect(violations).toEqual([]);
  });

  it('통과: 정상 체인(최종 1개는 자기참조, ToProcNo 실재)', () => {
    const violations = validateItems([
      { ProcNo: 1, ToProcNo: 2, IsLastProc: '0' },
      { ProcNo: 2, ToProcNo: 3, IsLastProc: '0' },
      { ProcNo: 3, ToProcNo: 3, IsLastProc: '1' },
    ]);
    expect(violations).toEqual([]);
  });

  it('통과: IsLastProc가 nchar(200) 패딩 공백을 포함해도 trim 비교로 인식', () => {
    const violations = validateItems([
      { ProcNo: 1, ToProcNo: 2, IsLastProc: '0' + ' '.repeat(199) },
      { ProcNo: 2, ToProcNo: 2, IsLastProc: '1' + ' '.repeat(199) },
    ]);
    expect(violations).toEqual([]);
  });

  it('통과: fan-in(여러 선행공정이 동일 ToProcNo를 가리킴)은 정상', () => {
    const violations = validateItems([
      { ProcNo: 1, ToProcNo: 3, IsLastProc: '0' },
      { ProcNo: 2, ToProcNo: 3, IsLastProc: '0' },
      { ProcNo: 3, ToProcNo: 3, IsLastProc: '1' },
    ]);
    expect(violations).toEqual([]);
  });

  it('위반: ToProcNo=0은 더 이상 최종행 특례가 아니며 집합 내 미실존이면 댕글링 위반', () => {
    const violations = validateItems([
      { ProcNo: 1, ToProcNo: 0, IsLastProc: '1' },
    ]);
    expect(violations).toContainEqual(
      expect.objectContaining({ rule: 'R1', row: 1, message: expect.stringContaining('0') }),
    );
  });
});

describe('validateSchedule (R2)', () => {
  it('위반: WorkStrDay/WorkEndDay가 비숫자 문자열', () => {
    const violations = validateSchedule([
      { WorkStrDay: '삼', WorkEndDay: '5', WorkerQty: 1 },
    ]);
    expect(violations).toContainEqual(
      expect.objectContaining({ rule: 'R2', row: 1, message: expect.stringContaining('WorkStrDay') }),
    );
  });

  it('위반: WorkEndDay < WorkStrDay', () => {
    const violations = validateSchedule([
      { WorkStrDay: '5', WorkEndDay: '3', WorkerQty: 1 },
    ]);
    expect(violations).toContainEqual(
      expect.objectContaining({ rule: 'R2', row: 1, message: expect.stringContaining('End') }),
    );
  });

  it('통과: WorkerQty가 0은 인원 미지정 관행으로 유효', () => {
    const violations = validateSchedule([
      { WorkStrDay: '1', WorkEndDay: '2', WorkerQty: 0 },
    ]);
    expect(violations).toEqual([]);
  });

  it('위반: WorkerQty가 음수', () => {
    const violations = validateSchedule([
      { WorkStrDay: '1', WorkEndDay: '2', WorkerQty: -1 },
    ]);
    expect(violations).toContainEqual(
      expect.objectContaining({ rule: 'R2', row: 1, message: expect.stringContaining('음수') }),
    );
  });

  it('통과: WorkStrDay/WorkEndDay 빈값 허용, WorkerQty null 허용', () => {
    const violations = validateSchedule([
      { WorkStrDay: '', WorkEndDay: '', WorkerQty: null },
    ]);
    expect(violations).toEqual([]);
  });

  it('통과: WorkStrDay/WorkEndDay 양의 정수 문자열, End>=Str, WorkerQty 양수', () => {
    const violations = validateSchedule([
      { WorkStrDay: '1', WorkEndDay: '1', WorkerQty: 3 },
    ]);
    expect(violations).toEqual([]);
  });
});

describe('versionedName', () => {
  it('버전 접미 없는 이름에 [vN] 부여', () => {
    expect(versionedName('용접 표준', 2)).toBe('용접 표준 [v2]');
  });

  it('기존 [vN] 접미를 제거하고 새 버전으로 재부여', () => {
    expect(versionedName('용접 표준 [v2]', 3)).toBe('용접 표준 [v3]');
  });
});

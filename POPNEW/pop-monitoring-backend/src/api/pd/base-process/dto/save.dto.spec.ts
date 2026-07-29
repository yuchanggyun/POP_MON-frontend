// 공정명등록(3590) 저장 DTO 단위 검증 — DB 불필요.
// ★ 이 파일의 존재 이유: QA R04 m-1 — `Number()` 강제변환이 타입 검사를 우회했다.
//   `Number(true)===1`이라 `{WorkingTag:'U', ProcSeq:true}`가 **ProcSeq=1 실존 행을 덮어쓴다**.
//   같은 파일 `textOr400`은 배열·불리언을 막는데 숫자 경로만 뚫려 있었다.
import { BadRequestException } from '@nestjs/common';
import { validateMasterRows, PD_BASE_PROCESS_COLUMN_LIMITS } from './save.dto';

/**
 * 유효한 행 — 여기에 한 필드만 바꿔 가며 경계를 친다.
 * ★ `U`는 **전체 필드**를 요구한다(저장 SP가 무조건 덮어써서 누락 시 기존 값이 소실되므로).
 *   그래서 최소 행이 아니라 전체 행이 기준이다.
 */
const base = (over: Record<string, unknown> = {}) => ({
  WorkingTag: 'U',
  ProcSeq: 1,
  ProcName: '테스트공정',
  Remark: '',
  FileSeq: 0,
  FileName: '',
  ...over,
});

describe('pd base-process save.dto (unit)', () => {
  describe('WorkingTag', () => {
    it('A/U/D만 허용한다', () => {
      // ★ 태그별로 ProcSeq 규칙이 다르다 — A는 0(채번은 Check SP가 한다), U/D는 기존 키(양수).
      expect(() =>
        validateMasterRows([base({ WorkingTag: 'A', ProcSeq: 0 })]),
      ).not.toThrow();
      for (const tag of ['U', 'D']) {
        expect(() =>
          validateMasterRows([base({ WorkingTag: tag })]),
        ).not.toThrow();
      }
      for (const tag of ['Q', '', 'a', 'X', null, undefined, 1]) {
        expect(() => validateMasterRows([base({ WorkingTag: tag })])).toThrow(
          BadRequestException,
        );
      }
    });

    it('master가 배열이 아니면 400', () => {
      for (const bad of [{}, 'x', 1, null, undefined]) {
        expect(() => validateMasterRows(bad)).toThrow(BadRequestException);
      }
    });
  });

  // ── ★ QA R04 m-1 회귀 구역 ────────────────────────────────────────────────
  describe('숫자 필드는 타입을 먼저 좁힌다 (Number() 강제변환 차단)', () => {
    /**
     * 각 값이 `Number()`를 통과했을 때 무엇이 되는지 함께 적는다 —
     * "왜 이게 위험한지"가 테스트만 보고 드러나야 한다.
     */
    const coercionTraps: [string, unknown, string][] = [
      ['불리언 true', true, 'Number(true)===1 → ProcSeq=1 실존 행을 덮어쓴다'],
      ['불리언 false', false, 'Number(false)===0'],
      ['단일요소 배열', [5], 'Number([5])===5 → 배열이 조용히 통과'],
      ['빈 배열', [], 'Number([])===0'],
      ['객체', { valueOf: () => 7 }, 'valueOf로 7이 될 수 있다'],
      ['빈 문자열', '', "Number('')===0"],
      ['공백 문자열', '   ', "Number('   ')===0"],
    ];

    // 강제변환 자체를 보려면 **추가 업무규칙이 없는 숫자 필드**로 쳐야 한다.
    // `ProcSeq`는 "U/D는 양수, A는 0"이라는 별도 규칙이 있어 원인이 섞인다 → `FileSeq` 사용.
    it.each(coercionTraps)('FileSeq에 %s → 400 (%s)', (_label, value) => {
      expect(() => validateMasterRows([base({ FileSeq: value })])).toThrow(
        BadRequestException,
      );
    });

    it('★ ProcSeq에도 같은 방어가 걸린다 — 실존 행 덮어쓰기 차단', () => {
      // `Number(true)===1`이므로 방어가 없으면 **ProcSeq=1 행이 수정된다**.
      // 이 화면은 게이트가 열리면 실제로 쓰기가 일어나므로 가장 위험한 경로다.
      expect(() => validateMasterRows([base({ ProcSeq: true })])).toThrow(
        BadRequestException,
      );
      expect(() => validateMasterRows([base({ ProcSeq: [1] })])).toThrow(
        BadRequestException,
      );
    });

    it('정상 숫자·숫자문자열은 통과한다 (과잉 차단 방지)', () => {
      for (const ok of [0, 1, 42, '0', '1', '42']) {
        expect(() => validateMasterRows([base({ FileSeq: ok })])).not.toThrow();
      }
      // ProcSeq는 U이므로 양수만 유효하다(업무규칙)
      for (const ok of [1, 42, '1', '42']) {
        expect(() => validateMasterRows([base({ ProcSeq: ok })])).not.toThrow();
      }
    });

    it('null/undefined는 0으로 취급한다 (기존 계약 유지)', () => {
      expect(() => validateMasterRows([base({ FileSeq: null })])).not.toThrow();
      expect(() =>
        validateMasterRows([base({ FileSeq: undefined })]),
      ).not.toThrow();
    });

    it('NaN·소수·INT32 초과는 400 (500으로 새지 않는다)', () => {
      for (const bad of ['abc', 1.5, '1.5', 2147483648, -2147483649]) {
        expect(() => validateMasterRows([base({ FileSeq: bad })])).toThrow(
          BadRequestException,
        );
      }
    });
  });

  describe('문자 필드', () => {
    it('배열·객체·불리언은 400', () => {
      for (const bad of [['x'], { a: 1 }, true]) {
        expect(() => validateMasterRows([base({ ProcName: bad })])).toThrow(
          BadRequestException,
        );
      }
    });

    it('★ null은 NULL로 보존한다 — 빈문자열로 뭉개면 왕복에서 값이 손상된다 (R03-3)', () => {
      const [row] = validateMasterRows([base({ Remark: null })]);
      expect(row.Remark).toBeNull();
    });

    it('컬럼 폭을 넘으면 400 — 상한은 sys.columns 실측치다', () => {
      const { ProcName, Remark, FileName } = PD_BASE_PROCESS_COLUMN_LIMITS;
      // ★ 이 값들은 **문자수**다. `sys.columns.max_length`는 바이트라 nvarchar는 ÷2다
      //   (그 오독이 QA R01 #1 — DTO가 정확히 2배여서 무음 절단이 났다).
      expect(ProcName).toBe(50);
      expect(Remark).toBe(1000);
      expect(FileName).toBe(500);

      expect(() =>
        validateMasterRows([base({ ProcName: 'x'.repeat(ProcName + 1) })]),
      ).toThrow(BadRequestException);
      // 경계값은 통과해야 한다
      expect(() =>
        validateMasterRows([base({ ProcName: 'x'.repeat(ProcName) })]),
      ).not.toThrow();
    });
  });
});

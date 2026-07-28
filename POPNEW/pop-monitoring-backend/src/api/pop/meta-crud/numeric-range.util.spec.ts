import { BadRequestException } from '@nestjs/common';
import {
  INT32_MAX,
  INT32_MIN,
  NUMERIC_RANGE_CODE,
  PROVISIONAL_DECIMAL_MAX,
  PROVISIONAL_DECIMAL_MIN,
  assertInt32,
  assertProvisionalDecimal,
  isInt32,
  isWithinProvisionalDecimal,
} from './numeric-range.util';

/**
 * 총괄아키텍트 조건 2 — 유틸 자체 단위 테스트.
 * 경계값 2147483647 **통과** / 2147483648 **거부** 를 양쪽 다 단언한다.
 */
describe('numeric-range.util — 상수', () => {
  it('int32 경계 상수가 SQL Server int 와 일치한다', () => {
    // 값을 리터럴로 다시 적어 대조한다(상수를 상수로 검증하는 항진명제 회피).
    expect(INT32_MAX).toBe(2147483647);
    expect(INT32_MIN).toBe(-2147483648);
    expect(INT32_MAX).toBe(Math.pow(2, 31) - 1);
    expect(INT32_MIN).toBe(-Math.pow(2, 31));
  });

  it('decimal 잠정 상한은 JS 안전정수 안에 있다(정밀도 보장)', () => {
    expect(PROVISIONAL_DECIMAL_MAX).toBe(999999999.99);
    expect(PROVISIONAL_DECIMAL_MIN).toBe(-999999999.99);
    expect(PROVISIONAL_DECIMAL_MAX).toBeLessThan(Number.MAX_SAFE_INTEGER);
  });
});

describe('isInt32 (순수 술어)', () => {
  it('★경계: 2147483647 통과 / 2147483648 거부', () => {
    expect(isInt32(2147483647)).toBe(true); // = INT32_MAX
    expect(isInt32(2147483648)).toBe(false); // = INT32_MAX + 1
  });

  it('★하한 경계: -2147483648 통과 / -2147483649 거부', () => {
    expect(isInt32(-2147483648)).toBe(true);
    expect(isInt32(-2147483649)).toBe(false);
  });

  it('평범한 정수는 통과', () => {
    expect(isInt32(0)).toBe(true);
    expect(isInt32(1)).toBe(true);
    expect(isInt32(-1)).toBe(true);
    expect(isInt32(1601)).toBe(true);
  });

  it('소수는 거부한다 (num() 소수 통과 결함 차단)', () => {
    expect(isInt32(1.5)).toBe(false);
    expect(isInt32(0.1)).toBe(false);
    expect(isInt32(-2.5)).toBe(false);
    // 정수값을 가진 부동소수는 통과해야 한다(2.0 === 2)
    expect(isInt32(2.0)).toBe(true);
  });

  it('NaN/Infinity/비숫자는 거부한다', () => {
    expect(isInt32(NaN)).toBe(false);
    expect(isInt32(Infinity)).toBe(false);
    expect(isInt32(-Infinity)).toBe(false);
    expect(isInt32('5')).toBe(false); // 문자열은 숫자 강제 전 단계에서 처리
    expect(isInt32(null)).toBe(false);
    expect(isInt32(undefined)).toBe(false);
    expect(isInt32({})).toBe(false);
  });
});

describe('assertInt32 (400 래퍼)', () => {
  it('★경계: 2147483647 은 통과하고 값을 그대로 돌려준다', () => {
    expect(assertInt32(2147483647, 'x.Seq')).toBe(2147483647);
    expect(() => assertInt32(2147483647, 'x.Seq')).not.toThrow();
  });

  it('★경계+1: 2147483648 은 BadRequestException(400)', () => {
    expect(() => assertInt32(2147483648, 'x.Seq')).toThrow(BadRequestException);
    // 500 계열(일반 Error)이 아니라 400 인지 상태코드로 확인한다
    try {
      assertInt32(2147483648, 'x.Seq');
      throw new Error('여기에 도달하면 안 된다 — 400이 나지 않았다');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      expect((e as BadRequestException).getStatus()).toBe(400);
    }
  });

  it('거부 메시지에 필드 경로·허용 범위·받은 값·grep 토큰이 실린다', () => {
    let msg = '';
    try {
      assertInt32(2147483648, 'detail[3].ProcNo');
    } catch (e) {
      msg = (e as BadRequestException).message;
    }
    expect(msg).toContain('detail[3].ProcNo');
    expect(msg).toContain('2147483647');
    expect(msg).toContain('2147483648');
    expect(msg).toContain(NUMERIC_RANGE_CODE);
  });

  it('소수·NaN 도 400으로 거부한다', () => {
    expect(() => assertInt32(1.5, 'x.Serl')).toThrow(BadRequestException);
    expect(() => assertInt32(NaN, 'x.Serl')).toThrow(BadRequestException);
    expect(() => assertInt32(Number('abc'), 'x.Serl')).toThrow(
      BadRequestException,
    );
  });

  it('메시지의 특수값 표기가 깨지지 않는다', () => {
    expect(() => assertInt32(NaN, 'x.A')).toThrow(/NaN/);
    expect(() => assertInt32(Infinity, 'x.A')).toThrow(/Infinity/);
    expect(() => assertInt32(null, 'x.A')).toThrow(/null/);
    expect(() => assertInt32(undefined, 'x.A')).toThrow(/undefined/);
  });
});

describe('isWithinProvisionalDecimal / assertProvisionalDecimal', () => {
  it('★경계: 999999999.99 통과 / 1000000000 거부', () => {
    expect(isWithinProvisionalDecimal(999999999.99)).toBe(true);
    expect(isWithinProvisionalDecimal(1000000000)).toBe(false);
    expect(assertProvisionalDecimal(999999999.99, 'd.Rate')).toBe(999999999.99);
    expect(() => assertProvisionalDecimal(1000000000, 'd.Rate')).toThrow(
      BadRequestException,
    );
  });

  it('★하한 경계: -999999999.99 통과 / -1000000000 거부', () => {
    expect(isWithinProvisionalDecimal(-999999999.99)).toBe(true);
    expect(isWithinProvisionalDecimal(-1000000000)).toBe(false);
  });

  it('소수는 허용한다(decimal 컬럼이므로)', () => {
    expect(isWithinProvisionalDecimal(1.5)).toBe(true);
    expect(isWithinProvisionalDecimal(0.01)).toBe(true);
    expect(assertProvisionalDecimal(480.0, 'd.StdWorkTime')).toBe(480);
  });

  it('운영 실측 최대값(StdWorkTime 480.00)은 여유 있게 통과한다', () => {
    // 2026-07-28 15:58 ERP-DB-MAIN/EVDM 실측: EVDM_TPDPOPProcTypeItem 700행 MAX
    expect(isWithinProvisionalDecimal(480.0)).toBe(true);
    expect(480.0).toBeLessThan(PROVISIONAL_DECIMAL_MAX / 10);
  });

  it('NaN/Infinity/비숫자는 거부한다', () => {
    expect(isWithinProvisionalDecimal(NaN)).toBe(false);
    expect(isWithinProvisionalDecimal(Infinity)).toBe(false);
    expect(isWithinProvisionalDecimal('1')).toBe(false);
    expect(() => assertProvisionalDecimal(NaN, 'd.Rate')).toThrow(
      BadRequestException,
    );
  });

  it('int32 상한(2147483648)은 decimal 범위에서도 거부된다', () => {
    // int 상한을 넘은 값이 decimal 필드로 새어 들어가는 경로도 함께 막힌다
    expect(isWithinProvisionalDecimal(2147483648)).toBe(false);
  });
});

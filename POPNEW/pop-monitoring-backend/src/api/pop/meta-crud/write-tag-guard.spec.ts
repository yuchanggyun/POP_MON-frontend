import { BadRequestException } from '@nestjs/common';
import {
  assertNoMixedNewAndExisting,
  censusWriteTags,
  isMixedNewAndExisting,
  MIXED_WRITE_TAG_CODE,
} from './write-tag-guard';

const A = { WorkingTag: 'A', ProcName: 'new' };
const U = { WorkingTag: 'U', ProcSeq: 10 };
const D = { WorkingTag: 'D', ProcSeq: 11 };

/** 던져진 예외를 잡아 돌려준다(메시지 검증용). 안 던지면 null. */
function capture(fn: () => void): unknown {
  try {
    fn();
    return null;
  } catch (e) {
    return e;
  }
}

describe('write-tag-guard — 허용 조합 (ARCH-01 §3.2 "안전한 조작 패턴")', () => {
  // 총괄아키텍트 지시: A만 / U만 / D만 / U+D 는 기존대로 통과해야 한다.
  it.each([
    ['A만', [A, A, A]],
    ['U만', [U, U]],
    ['D만', [D]],
    ['U+D', [U, D, U]],
    ['빈 배열', []],
  ])('%s → 통과', (_label, rows) => {
    expect(() => assertNoMixedNewAndExisting(rows)).not.toThrow();
    expect(isMixedNewAndExisting(rows)).toBe(false);
  });

  it('WorkingTag 미지정 행만으로 이뤄진 봉투 → 전부 A로 간주되어 통과', () => {
    // 봉투 규약: buildWriteEnvelope가 WorkingTag 없는 행을 'A'로 채운다 → 가드도 같은 규칙.
    // (proc-template-plan / studio cloneSchedule 페이로드가 실제로 이 모양이다)
    const rows = [{ TemplateSeq: 1 }, { TemplateSeq: 1, ProcSeq: 2 }];
    expect(() => assertNoMixedNewAndExisting(rows)).not.toThrow();
    expect(censusWriteTags(rows).newCount).toBe(2);
  });
});

describe('write-tag-guard — 거부 조합 (혼합 봉투)', () => {
  it.each([
    ['A+U', [A, U]],
    ['U+A (A가 뒤 — 예약범위 밖 키가 나는 원래 케이스)', [U, A]],
    ['A+D', [A, D]],
    ['A+U+D', [U, A, D]],
    ['A 다수 + U 다수', [A, A, U, U, A]],
    ['WorkingTag 미지정(=A) + U', [{ ProcName: 'x' }, U]],
  ])('%s → 400', (_label, rows) => {
    expect(() => assertNoMixedNewAndExisting(rows)).toThrow(
      BadRequestException,
    );
    expect(isMixedNewAndExisting(rows)).toBe(true);
  });
});

describe('write-tag-guard — 거부 사유 메시지', () => {
  it('조치 문구 + 고정 토큰 + 발생 지점 + 태그 census를 모두 담는다', () => {
    const err = capture(() =>
      assertNoMixedNewAndExisting([U, A, A], {
        screenKey: 'procType',
        chainKey: 'saveMaster',
      }),
    ) as BadRequestException;

    expect(err).toBeInstanceOf(BadRequestException);
    const msg = String((err.getResponse() as { message: string }).message);
    expect(msg).toContain('신규 등록만 따로 저장'); // 사용자 조치
    expect(msg).toContain(MIXED_WRITE_TAG_CODE); // 로그 grep 토큰
    expect(msg).toContain('procType.saveMaster'); // 발생 지점
    expect(msg).toContain('총 3행'); // 규모
    expect(msg).toContain('U=1');
    expect(msg).toContain('A=2'); // 원인 census
  });

  it('파이프라인 선검사는 페이로드 이름(master/detail)을 지점으로 남긴다', () => {
    const err = capture(() =>
      assertNoMixedNewAndExisting([A, U], {
        screenKey: 'baseProcess',
        payload: 'detail',
      }),
    ) as BadRequestException;
    const msg = String((err.getResponse() as { message: string }).message);
    expect(msg).toContain('baseProcess.detail');
  });

  it('컨텍스트 없이 호출해도 메시지가 만들어진다', () => {
    const err = capture(() =>
      assertNoMixedNewAndExisting([A, U]),
    ) as BadRequestException;
    const msg = String((err.getResponse() as { message: string }).message);
    expect(msg).toContain('meta-crud');
  });
});

describe('censusWriteTags', () => {
  it('태그별 집계 + 신규/비신규 분리', () => {
    const c = censusWriteTags([A, U, D, A, U]);
    expect(c.newCount).toBe(2);
    expect(c.existingCount).toBe(3);
    expect([...c.byTag.entries()]).toEqual([
      ['A', 2],
      ['U', 2],
      ['D', 1],
    ]);
  });

  it('WorkingTag가 문자열이 아니면 A로 센다 (buildWriteEnvelope와 동일 규칙)', () => {
    const c = censusWriteTags([
      { WorkingTag: { nested: true } },
      { WorkingTag: 5 },
      {},
    ]);
    expect(c.newCount).toBe(3);
    expect(c.existingCount).toBe(0);
  });
});

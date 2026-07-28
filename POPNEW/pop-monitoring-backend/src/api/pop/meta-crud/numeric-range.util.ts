import { BadRequestException } from '@nestjs/common';

/**
 * 수치 입력 범위 검증 — **전사 표준 유틸** (판정 게이트 G1-6)
 *
 * ── 승인 경위 ──────────────────────────────────────────────────────────────
 * 2026-07-28 KSYSTEM개발총괄아키텍트 판정 2로 신설 승인(S-03 총괄 경유 이행).
 * 화면별 로컬 헬퍼 5벌은 반려됐다 — 같은 검사를 10곳에 복붙하면 드리프트가 나고,
 * 그 드리프트가 R-16이 3회 재발한 메커니즘이기 때문이다.
 * 이 파일은 POP 5화면 전용이 아니라 **전사 표준**이다. 새 화면도 여기를 쓴다.
 *
 * ── 설계 제약(총괄 조건 1) ──────────────────────────────────────────────────
 * **순수 함수만 둔다.** DI 없음 · 모듈 등록 없음 · I/O 없음 · 엔진 실행 경로 무개입.
 * 판정 본체는 부작용 없는 술어(`isInt32` / `isWithinProvisionalDecimal`)이고,
 * `assert*`는 그 술어에 400 예외만 붙인 얇은 래퍼다. meta-crud 디렉터리에 있지만
 * 엔진 파일(`meta-crud.executor.ts` / `.pipeline.ts` / `envelope.util.ts`)은 건드리지 않는다.
 *
 * ── int 상한 근거 ──────────────────────────────────────────────────────────
 * **대상 Seq 계열이 전부 int(precision 10)** 이다. 따라서 상한은 2,147,483,647.
 *
 *   실측 일시 : 2026-07-28 15:58 (KST)
 *   실측 출처 : 서버 `ERP-DB-MAIN` / DB `EVDM`  (읽기전용 `ksystem_cli.core.db.q('prod', …)`)
 *   실측 스크립트 : `ksystem_cli/scripts/k2_g16_numeric_range_probe.py`
 *   실측 대상 : sys.columns × 6테이블 = 수치 컬럼 48개
 *     EVDM_TPDPOPLocation      CompanySeq/BizUnit/ProcLocSeq/LastUserSeq        → 전부 int(10,0)
 *     EVDM_TPDPOPLocationProc  CompanySeq/LocSeq/ProcLocSeq/ProcTypeSeq/…       → 전부 int(10,0)
 *     EVDM_TPDPOPBaseProcess   CompanySeq/ProcSeq/FileSeq/LastUserSeq           → 전부 int(10,0)
 *     EVDM_TPDPOPProcType      CompanySeq/ProcTypeSeq/LastUserSeq               → 전부 int(10,0)
 *     EVDM_TPDPOPProcTypeItem  Serl/ProcNo/ProcSeq/ToProcNo/SMToProcMovQty/
 *                              BizUnit/WC/TimeUnit/STWorkDay/WorkSerl/…         → int(10,0)
 *                              OverLapRate/StdWorkTime/StdWorkMan/
 *                              MatCostRate/LabCostRate/EtcCostRate              → **decimal(19,2)**
 *     EVDM_TPDPOPTemplate      CompanySeq/ClassSeq/TemplateSeq/LastUserSeq      → 전부 int(10,0)
 *     EVDM_TPDPOPTemplateItem  CompanySeq/TemplateSeq/Serl/ProcTypeSeq/
 *                              ProcNo/ToProcNo/LastUserSeq                      → 전부 int(10,0)
 *
 * ── 왜 클램프가 아니라 400인가 (총괄 판정 2 채택) ───────────────────────────
 * 범위를 벗어난 값을 조용히 잘라 넣으면 "사용자가 요청한 것과 다른 결과"가 200 OK로
 * 되돌아간다. 이는 R-03 채번 결함(잘못된 DataSeq로 조용히 저장)과 **정확히 같은 실패 계열**이다.
 * 실패는 시끄러워야 한다 → 전부 400.
 *
 * ── 이 유틸이 막지 않는 것 (의도) ──────────────────────────────────────────
 * · 값의 업무 의미(존재하는 Seq인지, 참조 무결성) — Check SP 소관이다.
 * · decimal 소수 자릿수(scale 2 초과) — SQL Server가 반올림하는 무음 변조가 남아 있다.
 *   같은 결함 계열이지만 프론트 전송 포맷 영향 범위가 달라 별건으로 보고했다(총괄 회신 참조).
 */

/** 거부 로그를 grep할 수 있게 하는 고정 토큰. 메시지 문구가 바뀌어도 이 토큰은 유지한다. */
export const NUMERIC_RANGE_CODE = 'G1-6';

/** SQL Server `int` 하한 (-2^31). */
export const INT32_MIN = -2147483648;

/** SQL Server `int` 상한 (2^31-1). 경계값 테스트의 기준점. */
export const INT32_MAX = 2147483647;

/**
 * decimal(19,2) 컬럼의 **업무상 실효 상한**. 컬럼 물리 상한이 아니다.
 *
 * 잠정값. decimal(19,2) 실제 상한(99,999,999,999,999,999.99 — 정수부 17자리, 9경대)은
 * JS 안전정수(`Number.MAX_SAFE_INTEGER` = 9,007,199,254,740,991, 16자리)를 초과해
 * 그대로 쓰면 비교 자체가 부정확해진다. 그래서 업무상 실효 상한으로 대체함.
 *
 * 운영 실데이터 실측(2026-07-28 15:58, `ERP-DB-MAIN`/`EVDM`, EVDM_TPDPOPProcTypeItem 700행):
 *   StdWorkTime                                    MAX 480.00 / MIN 1.00
 *   OverLapRate·MatCostRate·LabCostRate·EtcCostRate MAX   0.00 / MIN 0.00
 * → 실측 최대값(480.00)이 잠정 상한의 1/10(99,999,999.99)에 한참 못 미친다.
 *   총괄아키텍트 사전 판정 기준("실측값이 1/10 미만이면 그대로 확정")을 충족한다.
 *
 * TODO(총괄아키텍트): 리스크 등록부에 확정 반영되면 상수명에서 PROVISIONAL 을 뗀다.
 *   적용 범위를 다른 decimal 컬럼으로 넓힐 때는 **그 컬럼의 운영 MAX를 다시 실측**할 것.
 *   (위 실측은 EVDM_TPDPOPProcTypeItem 5컬럼 한정이다.)
 */
export const PROVISIONAL_DECIMAL_MAX = 999_999_999.99;

/** 위 상한의 대칭 하한. 음수 입력도 같은 폭으로만 허용한다. */
export const PROVISIONAL_DECIMAL_MIN = -999_999_999.99;

/**
 * 순수 술어 — `int` 컬럼에 손실 없이 담기는 값인가.
 *
 * `Number.isInteger`가 소수(1.5)와 NaN/Infinity를 함께 걸러낸다.
 * 소수 차단은 의도적이다: `num()` 헬퍼가 `Number.isFinite`만 보던 탓에
 * `Serl`·`ProcNo` 같은 int 컬럼으로 1.5가 흘러갔다(총괄 추가 지시 1건).
 */
export function isInt32(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= INT32_MIN &&
    value <= INT32_MAX
  );
}

/** 순수 술어 — decimal 업무 실효 범위 안의 유한수인가. 소수는 허용한다. */
export function isWithinProvisionalDecimal(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= PROVISIONAL_DECIMAL_MIN &&
    value <= PROVISIONAL_DECIMAL_MAX
  );
}

/** 거부 메시지에 값을 실을 때의 안전 표기(길이 제한 · 특수값 표기). */
function formatValue(value: unknown): string {
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'NaN';
    if (!Number.isFinite(value)) return value > 0 ? 'Infinity' : '-Infinity';
    return String(value);
  }
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  const s = String(value as string);
  return s.length > 32 ? `${s.slice(0, 32)}…` : s;
}

/**
 * `int` 컬럼용 범위 단언. 위반이면 400, 아니면 검증된 number를 그대로 돌려준다.
 *
 * @param value 이미 숫자로 강제된 값(각 DTO의 `Number()` / `num()` 통과분)
 * @param label 오류 메시지에 실을 필드 경로. 예: `detail[3].ProcNo`
 */
export function assertInt32(value: unknown, label: string): number {
  if (isInt32(value)) return value;
  throw new BadRequestException(
    `${label}: 정수 범위를 벗어났습니다 ` +
      `(허용 ${INT32_MIN} ~ ${INT32_MAX}, 받은 값 ${formatValue(value)}) ` +
      `[${NUMERIC_RANGE_CODE} 수치범위]`,
  );
}

/**
 * decimal(19,2) 컬럼용 범위 단언. 위반이면 400, 아니면 검증된 number를 돌려준다.
 * 소수는 허용한다(그게 decimal 컬럼이다). 정수 여부는 검사하지 않는다.
 */
export function assertProvisionalDecimal(
  value: unknown,
  label: string,
): number {
  if (isWithinProvisionalDecimal(value)) return value;
  throw new BadRequestException(
    `${label}: 허용 범위를 벗어났습니다 ` +
      `(허용 ${PROVISIONAL_DECIMAL_MIN} ~ ${PROVISIONAL_DECIMAL_MAX}, ` +
      `받은 값 ${formatValue(value)}) [${NUMERIC_RANGE_CODE} 수치범위]`,
  );
}

import { BadRequestException } from '@nestjs/common';

/**
 * 혼합 저장 차단 가드 — ARCH-01 "B안"(게이트 ON 유지 + 혼합 저장만 차단).
 *
 * ── 왜 필요한가 ────────────────────────────────────────────────────────────
 * K-System Check SP들은 신규키를 이렇게 만든다.
 *
 *     EXEC @Seq = _SCOMCreateSeq(..., @WorkCount = (A행 수))   -- 예약 '전' 값을 반환
 *     UPDATE ... SET key = @Seq + A.DataSeq  WHERE A.WorkingTag = 'A' AND A.Status = 0
 *
 * 즉 **유효 신규키 범위는 `@Seq+1 … @Seq+(A행 수)` 뿐**이다. 이 범위를 벗어난 키가 INSERT되면
 * 그 테이블은 다음 신규 저장에서 PK 충돌로 500이 나고, 롤백에 `_TCOMCreateSeqMax` 증가분까지
 * 함께 묻혀 **신규 등록이 영구 불가**해진다. 1차 저장은 200 OK로 성공하므로 조회 테스트로는
 * 절대 관측되지 않는다. (근거: ARCH-01 §1.1, §4 — 설계자1 운영 DB 원문 실측)
 *
 * `envelope.util.buildWriteEnvelope`가 DataSeq를 **WorkingTag 그룹별 1-based**로 매기도록
 * 고쳐진 뒤로 A행 DataSeq는 항상 1..N이라 위 범위를 지킨다(QA R02 조치). 이 가드는 그 위에
 * 얹는 **두 번째 방벽**이다 — 사장 승인 B안에 따라 쓰기 게이트를 열어 둔 채로 운영하므로,
 * 엔진 계약이 어떤 이유로든(행이 DataSeq를 명시해 오는 경로, Check SP의 Status 판정으로
 * @Count가 줄어드는 경로 — ARCH-01 §4 L1 주석 참조) 어긋나도 오염이 0이 되도록 한다.
 *
 * ── 무엇을 막는가 ──────────────────────────────────────────────────────────
 * "하나의 저장 봉투에 신규(A)행과 신규 아닌 행이 함께 들어온 경우"를 400으로 거부한다.
 *
 *   허용: A만 / U만 / D만 / U+D      (ARCH-01 §3.2 "안전한 조작 패턴" 표)
 *   거부: A+U / A+D / A+U+D          (같은 표의 "혼합 = 위험" 행)
 *
 * ※ 총괄아키텍트 지시문은 허용 조합으로 `A만 / U만 / D만 / U+D` 를 열거했다. `A+D`는 그
 *   허용 목록에 없고, ARCH-01 §3.2가 `[D,A]`를 명시적으로 **위험**으로 분류하므로
 *   ("A행이 봉투 맨 앞부터 연속"이 아닌 순간 예약범위 밖 키가 생긴다) 같은 결함 클래스로 보고
 *   함께 거부한다. 지시문의 4개 허용 조합은 전부 그대로 통과한다.
 *
 * ── 무엇을 막지 않는가 ─────────────────────────────────────────────────────
 * 체인 2단계(`input: 'previous'`)가 Check SP 출력행을 그대로 다시 싣는 경로는 이 가드를
 * 타지 않는다. 그 행들은 사용자 페이로드가 아니라 temp 테이블의 확정 결과이고(A/U 혼재가 정상),
 * `execWriteChain` 내부에서 `buildWriteEnvelope`로 직접 만들어지기 때문이다.
 * 가드는 **엔진 진입점(execWriteChain 인자 / runPipeline 원본 페이로드)** 에만 건다.
 */

/**
 * 신규행 태그.
 * `WorkingTag`가 문자열이 아닌 행은 `buildWriteEnvelope`가 'A'로 채우므로(envelope.util.ts)
 * 여기서도 **같은 규칙**으로 신규로 센다. 두 곳의 판정이 갈리면 가드가 통과시킨 봉투가
 * SP에서는 A로 취급되는 구멍이 생긴다.
 */
const NEW_TAG = 'A';

/** 봉투 한 벌의 WorkingTag 구성. */
export interface WriteTagCensus {
  /** 신규(A) 행 수 — WorkingTag 미지정 행 포함 */
  newCount: number;
  /** 신규가 아닌 행 수 (U/D 등) */
  existingCount: number;
  /** 태그별 행 수 (첫 등장 순서 유지) */
  byTag: Map<string, number>;
}

/** 거부 로그를 grep할 수 있게 하는 고정 토큰. 메시지 문구가 바뀌어도 이 토큰은 유지한다. */
export const MIXED_WRITE_TAG_CODE = 'ARCH-01';

/** 사용자에게 보이는 조치 문구(모든 화면 공통 — 화면별 도메인 명사를 쓰지 않는다). */
export const MIXED_WRITE_TAG_MESSAGE =
  '신규(A) 행과 기존 행(U/D)을 한 번에 저장할 수 없습니다 — 신규 등록만 따로 저장해 주세요.';

/** `buildWriteEnvelope`와 동일한 규칙으로 행의 WorkingTag를 해석한다. */
function tagOf(row: Record<string, unknown>): string {
  return typeof row.WorkingTag === 'string' ? row.WorkingTag : NEW_TAG;
}

/** 봉투 행들의 WorkingTag 구성을 센다. 판정 없이 사실만 돌려준다(테스트·로깅용). */
export function censusWriteTags(
  rows: readonly Record<string, unknown>[],
): WriteTagCensus {
  const byTag = new Map<string, number>();
  let newCount = 0;
  for (const row of rows) {
    const tag = tagOf(row);
    byTag.set(tag, (byTag.get(tag) ?? 0) + 1);
    if (tag === NEW_TAG) newCount += 1;
  }
  return { newCount, existingCount: rows.length - newCount, byTag };
}

/** 신규(A)와 비신규가 한 봉투에 섞였는가. */
export function isMixedNewAndExisting(
  rows: readonly Record<string, unknown>[],
): boolean {
  const { newCount, existingCount } = censusWriteTags(rows);
  return newCount > 0 && existingCount > 0;
}

/** 거부 메시지에 붙일 출처 표기(어느 화면·어느 체인·어느 페이로드에서 났는지). */
export interface WriteTagGuardContext {
  /** 레지스트리 screenKey (예: 'procType') */
  screenKey?: string;
  /** 쓰기 체인 키 (예: 'saveMaster') */
  chainKey?: string;
  /** 파이프라인 원본 페이로드 이름 (예: 'master' | 'detail') */
  payload?: string;
}

function originOf(ctx: WriteTagGuardContext): string {
  const parts = [ctx.screenKey, ctx.chainKey ?? ctx.payload].filter(
    (p): p is string => !!p,
  );
  return parts.length > 0 ? parts.join('.') : 'meta-crud';
}

/**
 * 혼합 봉투면 400(BadRequestException)으로 거부한다. 아니면 무동작.
 *
 * 메시지에는 ① 사용자 조치 문구 ② 고정 토큰(ARCH-01) ③ 발생 지점 ④ 태그 census를 담는다.
 * ④가 없으면 "어느 그리드의 몇 번째 행이 문제인지" 재현이 안 돼 운영 문의가 되돌아온다.
 */
export function assertNoMixedNewAndExisting(
  rows: readonly Record<string, unknown>[],
  ctx: WriteTagGuardContext = {},
): void {
  const census = censusWriteTags(rows);
  if (census.newCount === 0 || census.existingCount === 0) return;

  const breakdown = [...census.byTag.entries()]
    .map(([tag, count]) => `${tag}=${count}`)
    .join(', ');
  throw new BadRequestException(
    `${MIXED_WRITE_TAG_MESSAGE} ` +
      `[${MIXED_WRITE_TAG_CODE} 채번계약] ${originOf(ctx)}: ` +
      `총 ${rows.length}행(${breakdown})`,
  );
}

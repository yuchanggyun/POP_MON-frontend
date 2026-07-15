/**
 * 부품판매 반자동화 서브1 — 서버 조회 (원시 SQL, READ-ONLY).
 *
 * 실측 근거: docs/superpowers/specs/2026-07-15-sl-parts-auto-design.md §4·§5
 * ⚠ 이 모듈은 SELECT/EXEC(읽기전용 SP)만 한다. DML 금지.
 */
import { sql } from './db.mjs';

/**
 * 현 회계연도 시작월(YYYYMM).
 * `_TLGWHStock.PrevQty`는 회계연도 시작월에만 채워지므로 창고재고 집계 범위의 하한이 된다.
 * 하드코딩 금지 — 회기가 바뀌면 100배 오차가 난다(스펙 §5).
 *
 * ⚠ 브리프 초안 SQL(`_TCOMEnv` ⋈ `_TDAAccFiscal` ON `F.FiscalSeq = CONVERT(INT,E.EnvValue)`,
 *   `F.StartDate`)은 실측 결과 기각 — sys.columns 확인 결과 `_TDAAccFiscal`에
 *   `FiscalSeq`/`StartDate` 컬럼 자체가 없다(실제: `FiscalSerl`, `FrSttlYM`, `ToSttlYM`).
 *   게다가 이 DB의 `_TDAAccFiscal`은 CompanySeq=1 기준 FiscalYear=2023(FrSttlYM=202301~
 *   ToSttlYM=202312)에서 갱신이 멈춰 있어, "현재"(2026) 회계연도에 대응하는 행 자체가 없다
 *   (브리프가 가정한 단순 조인으로는 어떤 컬럼명을 쓰든 NULL이 나온다).
 *
 *   ERP가 실제로 회계기간을 산정하는 로직은 `_SLGGetInOutStock`(스펙 §5가 등가로 인용한 SP)이
 *   내부에서 호출하는 `_SACGetAccTerm`이다. 그 SP는:
 *     1) `_TDAAccFiscal`에 정확히 매치되는 행이 있으면 그 FrSttlYM/ToSttlYM을 그대로 반환하고,
 *     2) 없으면(현재 이 DB의 상태) `_TCACompany.SttlMonth`(결산월) ⋈ `_TDASMinor`
 *        (MajorSeq=1014)로 회계연도를 동적 산출한다(12월 결산법인이면 YYYY+'01'~YYYY+'12').
 *   이 분기 로직을 JS/SQL로 재구현하는 대신 기존 SP를 그대로 EXEC한다 — ERP 실제 판정과
 *   100% 일치를 보장하고, 재구현에 따른 추측/불일치 위험을 없앤다. `_SACGetAccTerm`은
 *   내부에 INSERT/UPDATE/DELETE가 없는 순수 조회·계산 SP(SELECT + OUTPUT 파라미터 할당만).
 *
 *   실측(EXEC _SACGetAccTerm @CompanySeq=1, @CurrDate=NULL):
 *     FrYM='202601', ToYM='202612' (CompanySeq=1의 `_TCACompany.SttlMonth`=12 → 달력연도 회기).
 *   → 스펙 §5가 명시한 "현 회기 202601~202612 실측"과 일치.
 */
export async function getFiscalStartYM(pool) {
  const req = pool.request();
  req.input('CompanySeq', sql.Int, 1);
  // NULL → SP 내부에서 GETDATE() 사용(DB 서버 시각 기준, 클라이언트 시계 불일치 회피)
  req.input('CurrDate', sql.NChar(8), null);
  req.output('FrYM', sql.NChar(6));
  req.output('ToYM', sql.NChar(6));

  const result = await req.execute('_SACGetAccTerm');
  const raw = result.output?.FrYM;
  const ym = raw ? String(raw).trim() : '';

  if (!/^\d{6}$/.test(ym)) {
    throw new Error(
      `회계연도 시작월을 구하지 못했습니다 (_SACGetAccTerm 결과: ${JSON.stringify(result.output)})`
    );
  }
  return ym;
}

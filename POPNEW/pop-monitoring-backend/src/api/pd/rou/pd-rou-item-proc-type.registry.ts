import { MetaCrudRegistry } from '../../pop/meta-crud/meta-crud.types';

/**
 * 품목별공정흐름유형등록 (제뉴인 원본, PgmSeq 969 / FrmPDROUItemProcType)
 *
 * 측정: ERP-DB-MAIN / EVDM · 2026-07-28 22:05 · READ-ONLY
 * 실측 도구: `ksystem_cli/core/prod_readonly.py` (전사 공통 규칙 R4)
 * 메타 재생성: `python ksystem_cli/scripts/extract_pd_screen.py --pgm-seq 969 --route pd/rou/item-proc-type ...`
 *
 * ── SP 체인 (실측) ─────────────────────────────────────────────────────────
 *   outer ServiceSeq 2510 → inner ProcessServiceSeq **2509**
 *     2509.Method1 → _SPDROUItemProcTypeQuery   (조회)
 *     2509.Method3 → _SPDROUItemProcTypeCheck   (저장 OrderSeq 1, Tx 143001, 입력 original)
 *     2509.Method2 → _SPDROUItemProcTypeSave    (저장 OrderSeq 2, Tx 143002, 입력 previous)
 *   → `defaultServiceSeq`는 **inner 2509**. (outer 2510을 쓰면 조회는 통과하고 쓰기만 깨진다)
 *   → 봉투 스키마 확인: 2509에 DataBlock1 존재.
 *
 * ── ★ 화면명과 실제 테이블이 다르다 ────────────────────────────────────────
 *   화면·SP 이름은 `...ItemProcType`인데 **실제 대상 테이블은 `_TPDROUItemProcRev`**다.
 *   (`_TPDROUItemProcType`도 존재하지만 **행이 0건**이고 SP가 쓰지 않는다 — 이름만 보고
 *    그쪽을 잡으면 조용히 빈 테이블을 다루게 된다)
 *   근거: Save SP 원문의 `DELETE/UPDATE/INSERT INTO _TPDROUItemProcRev`, temp `#TPDROUItemProcRev`.
 *
 *   `_TPDROUItemProcRev` 스키마(문자수 기준):
 *     CompanySeq int · ItemSeq int · ProcRev nchar(2) · ProcTypeSeq int
 *     IsProcType nchar(1) · ProcRevName nvarchar(40) NULL · LastUserSeq int · LastDateTime datetime
 *   행수: 회사1=78,440 / 3=4,670 / 4=4,670 / 5=1,954 / 6=4,494
 *
 * ── 채번 ───────────────────────────────────────────────────────────────────
 *   `_SCOMCreateSeq` **미사용**. Save SP가 `ProcRev = (SELECT MAX(ProcRev)+…)` 방식으로 차수를 매긴다.
 *   → 공유 엔진의 DataSeq 채번 이슈(ARCH-01)와 **무관**하다.
 *
 * ── 정렬 ───────────────────────────────────────────────────────────────────
 *   조회 SP에 `ORDER BY C.ItemNo, A.ProcRev`가 **있다** → 웹에서 재정렬 금지.
 *
 * ── 검증(Check SP) ─────────────────────────────────────────────────────────
 *   ① 같은 품목에 같은 공정흐름유형 중복 지정 차단 (`GROUP BY ItemSeq, ProcTypeSeq HAVING COUNT>1`)
 *   ② `_SCOMCodeDeleteCheck('_TPDROUItemProcRev', …, 'ItemSeq,ProcRev')` — **복합키 가드**
 *      가드 3건(전부 IsCheck='1'): `_TPDROUItemProcMat` / `_TPDROUItemProcWC` / `_TPDROUItemProcRevFactUnit`
 *      ※ 공정명등록(3590)의 단일키(ProcSeq) 가드와 달리 여기는 **(ItemSeq, ProcRev) 복합키**다.
 */
export const PD_ROU_ITEM_PROC_TYPE_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdRouItemProcType',
  pgmSeq: 969,
  defaultServiceSeq: 2509,
  queries: {
    list: { sp: '_SPDROUItemProcTypeQuery', dataBlock: 'DataBlock1' },
  },
  chains: {
    save: [
      { sp: '_SPDROUItemProcTypeCheck', input: 'original' },
      { sp: '_SPDROUItemProcTypeSave', input: 'previous' },
    ],
  },
  chainDataBlocks: { save: 'DataBlock1' },
  writeGateEnvKey: 'PD_ROU_ITEM_PROC_TYPE_WRITE_ENABLED',
};

/**
 * 삭제가드 — `_TCOMCodeDeleteCheck WHERE TableName='_TPDROUItemProcRev' AND IsCheck='1'`
 * **복합키 (ItemSeq, ProcRev)** 로 참조를 검사한다.
 * 측정: ERP-DB-MAIN / EVDM · 2026-07-28 · READ-ONLY
 */
export const PD_ROU_ITEM_PROC_TYPE_DELETE_GUARDS: readonly {
  table: string;
  keys: readonly string[];
}[] = [
  // 정렬 기준은 SQL `ORDER BY UseTableName`과 동일하게 유지한다(테스트가 순서까지 대조)
  { table: '_TPDROUItemProcMat', keys: ['ItemSeq', 'ProcRev'] },
  { table: '_TPDROUItemProcRevFactUnit', keys: ['ItemSeq', 'ProcRev'] },
  { table: '_TPDROUItemProcWC', keys: ['ItemSeq', 'ProcRev'] },
];

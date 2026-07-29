import { MetaCrudRegistry } from '../../pop/meta-crud/meta-crud.types';

/**
 * BOM 조회 계열 3화면 (제뉴인 원본, 전부 **조회 전용**).
 *
 * 조회 전용이라 쓰기 체인·게이트·채번·인증이 전부 무관하다.
 * (`chains`는 타입 요구라 빈 객체, `writeGateEnvKey`는 실행 경로가 없어 사용되지 않는다)
 *
 * 메타 재생성(★앱 대상 DB 고정):
 *   python ksystem_cli/scripts/extract_pd_screen.py --pgm-seq {N} --route {route} \
 *     --out-json frontend/POPNEW/pop-monitoring-frontend/screen-config/pd-meta \
 *     --out-lua docs/pd-web/lua-dump
 *   산출 JSON의 `_provenance`가 ERP-DB-MAIN / EVDMCommon 임을 증언한다.
 *
 * 입력 계약은 **SP 원문 OPENXML WITH 절**에서 실측했다(2026-07-28, ERP-DB-MAIN/EVDM).
 * 검색 컨트롤 메타가 아니라 SP가 실제로 읽는 필드가 계약이다.
 */

/**
 * BOM조회 (3281 / FrmPDBOMList) — `_SPDBOMListQuery`
 *
 * ★ 입력 봉투가 **DataBlock2**다 (SP L41 `OPENXML(..., N'/ROOT/DataBlock2', ...)`).
 *   DataBlock1로 보내면 조건이 전부 비어 전 건이 조회된다 — 조용히 틀리는 경로.
 * ★ ORDER BY 없음 → 서비스가 정렬을 명시한다.
 * ★ SP에 `IF @WorkingTag='PN' … ELSE …` 분기가 있다(L50/L82).
 *   원본 화면의 KWF 행은 `WorkingTag=NULL`이라 ELSE로 간다.
 *   엔진은 조회 시 'Q'를 보내므로 **동일하게 ELSE** — 원본 동등.
 *
 * 입력: ItemNameTree/ItemNoTree/ItemSpecTree nvarchar(100), UMItemClass int, AssetSeq int, PlanYear nchar(4)
 */
export const PD_BOM_LIST_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdBomList',
  pgmSeq: 3281,
  defaultServiceSeq: 1874,
  dataBlock: 'DataBlock2',
  queries: {
    list: { sp: '_SPDBOMListQuery', dataBlock: 'DataBlock2' },
  },
  chains: {},
  writeGateEnvKey: 'PD_BOM_LIST_WRITE_ENABLED', // 미사용(조회 전용)
};

/**
 * BOM역전개조회 (963 / FrmPDReversBOM) — `_SPDReversBOMQuery`
 *
 * 입력: ItemSeq int(필수), ItemBOMRev nchar(4), StdQty decimal(19,5)
 * SP 기본값 처리: `ItemBOMRev=''` → '00', `StdQty=0` → 1  (웹은 이 기본값을 흉내내지 않고
 * 빈 값을 그대로 넘겨 SP가 판단하게 둔다 — 원본 동등)
 * ORDER BY `A.TextLevel` 존재 → SP 정렬을 그대로 보존해야 한다(트리 순서).
 */
export const PD_BOM_REVERS_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdBomRevers',
  pgmSeq: 963,
  defaultServiceSeq: 1730,
  queries: {
    list: { sp: '_SPDReversBOMQuery', dataBlock: 'DataBlock1' },
  },
  chains: {},
  writeGateEnvKey: 'PD_BOM_REVERS_WRITE_ENABLED', // 미사용
};

/**
 * Summarized BOM조회 (964 / FrmPDSummarizedBOM) — `_SPDSummarizedBOMQuery`
 *
 * 입력: ItemSeq int(필수), ItemBomRev nchar(2), Qty decimal(19,5), AssetSeq int, IsGroupItem nchar(1)
 * ※ `ItemBomRev` 철자 주의 — 역전개는 `ItemBOMRev`(대문자 O), 여기는 `ItemBomRev`다.
 *   SP OPENXML WITH 절 기준이라 틀리면 조건이 조용히 무시된다.
 * 내부에서 `_SPDBOMSpread`를 호출해 BOM을 전개하므로 무거운 조회다.
 * ORDER BY `A.BOMLevelText` 존재 → 레벨 순서 보존 필수.
 */
export const PD_BOM_SUMMARIZED_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdBomSummarized',
  pgmSeq: 964,
  defaultServiceSeq: 1744,
  queries: {
    list: { sp: '_SPDSummarizedBOMQuery', dataBlock: 'DataBlock1' },
  },
  chains: {},
  writeGateEnvKey: 'PD_BOM_SUMMARIZED_WRITE_ENABLED', // 미사용
};

// ── EVDM 변형 조회 3화면 (2026-07-28 추가) ──────────────────────────────────
// 측정: ERP-DB-MAIN / EVDM · 2026-07-28 22:53 · READ-ONLY
// 전부 조회 전용. 입력 계약은 SP 원문 OPENXML + WITH 절 실측.

/**
 * Summarized BOM조회_evdm (2002937 / FrmPDSummarizedBOM_evdm) — `evdm_SPDSummarizedBOMQuery`
 * 입력(DataBlock1): ItemSeq int(필수) · ItemBomRev nchar(2) · Qty decimal(19,5) · AssetSeq int · IsGroupItem nchar(1)
 * ★ `ORDER BY A.BOMLevelText` 있음 → 재정렬 금지(레벨 순서 붕괴).
 * 표준판(964 `_SPDSummarizedBOMQuery`)과 입력이 동일하나 **SP·ServiceSeq가 별개**다.
 */
export const PD_BOM_SUMMARIZED_EVDM_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdBomSummarizedEvdm',
  pgmSeq: 2002937,
  defaultServiceSeq: 2000548,
  queries: {
    list: { sp: 'evdm_SPDSummarizedBOMQuery', dataBlock: 'DataBlock1' },
  },
  chains: {},
  writeGateEnvKey: 'PD_BOM_SUMMARIZED_EVDM_WRITE_ENABLED', // 미사용
};

/**
 * 생산계획별 발주량산정 BOM조회_evdm (2003227 / FrmPDSummarizedBOM2_evdm)
 *   — `evdm_SPDSummarizedBOMPOQuery`
 * 입력(DataBlock1): ItemSeq int(필수) · ItemBomRev nchar(2) · Qty decimal(19,5) · AssetSeq int
 *   · IsGroupItem nchar(1) · **DateFr nchar(6)** · **FactUnit int**   ← 위 화면보다 2개 많다
 * ★ `ORDER BY A.BOMLevelText` 있음 → 재정렬 금지.
 */
export const PD_BOM_PLAN_ORDER_QTY_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdBomPlanOrderQty',
  pgmSeq: 2003227,
  defaultServiceSeq: 2002680,
  queries: {
    list: { sp: 'evdm_SPDSummarizedBOMPOQuery', dataBlock: 'DataBlock1' },
  },
  chains: {},
  writeGateEnvKey: 'PD_BOM_PLAN_ORDER_QTY_WRITE_ENABLED', // 미사용
};

/**
 * Summarized 설계BOM조회_evdm (2003393 / FrmPDSummarizedEBOM_evdm) — `evdm_SPDSummarizedEBOMQuery`
 *
 * ⚠ **이 화면의 정본은 여기가 아니다** (총괄 판정 2026-07-29).
 *   같은 원본 화면이 ERP 웹(`:3000`)의 `/ebom-summary`(`lib/ebomSummary.mjs`)에도 구현돼 있고,
 *   그쪽이 정본이다 — ① 자매 화면 2003548(3세대)과 세대 설정으로 코드를 공유하고
 *   ② **BizUnit → PLM BIZ_GROUP 매핑 검증**을 갖췄다(매핑에 없는 사업부문은 BOM 전개가 아예 안 돼
 *   **항상 0행**이 되는데, 가드가 없으면 사용자가 원인을 알 수 없다) ③ 성능·정렬을 운영에서 실측했다.
 *   → POP 웹(`:3002`)의 PD 화면 목록에서 이 화면은 **제외**했다.
 *   이 엔드포인트는 통합테스트 자산으로 유지하되, **새 소비자를 붙이기 전에 위 판정을 먼저 볼 것.**
 *   근거: `docs/handoff/2026-07-29-pd-web-handoff.md` §14
 *
 * ★★ 입력 봉투가 **DataBlock2**다 (SP 원문 실측). BOM조회(3281)와 같은 함정이며,
 *    DataBlock1로 보내면 조건 변수가 NULL이 되어 **200 OK로 0건**이 나온다.
 * 입력(DataBlock2): ItemSeq int · ItemNo nvarchar(200) · ItemBomRev nchar(2) · Qty decimal(19,5)
 *   · AssetSeq int · IsGroupItem nchar(1) · BizUnit nvarchar(50) · SerialNo nvarchar(200)
 *   · SpecSeq int · SpecSerl int · ModelSeq int · OrderInfoSeq int
 * ★ `ORDER BY A.BOMLevelText` 있음 → 재정렬 금지.
 */
export const PD_BOM_SUMMARIZED_EBOM_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdBomSummarizedEbom',
  pgmSeq: 2003393,
  defaultServiceSeq: 2002876,
  dataBlock: 'DataBlock2',
  queries: {
    list: { sp: 'evdm_SPDSummarizedEBOMQuery', dataBlock: 'DataBlock2' },
  },
  chains: {},
  writeGateEnvKey: 'PD_BOM_SUMMARIZED_EBOM_WRITE_ENABLED', // 미사용
};

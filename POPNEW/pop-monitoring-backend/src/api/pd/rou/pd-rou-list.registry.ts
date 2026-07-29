import { MetaCrudRegistry } from '../../pop/meta-crud/meta-crud.types';

/**
 * ROU 조회 계열 2화면 (제뉴인 원본, **조회 전용**).
 *
 * 측정: ERP-DB-MAIN / EVDM · 2026-07-28 22:53 · READ-ONLY
 * 도구: `ksystem_cli/core/prod_readonly.py` · 메타: `ksystem_cli/scripts/extract_pd_screen.py`
 * 입력 계약은 **SP 원문 `OPENXML` + `WITH` 절**에서 실측했다(화면 컨트롤 메타가 아니라).
 *
 * 조회 전용이라 쓰기 체인·게이트·채번·인증이 전부 무관하다(`chains`는 타입 요구로 빈 객체).
 */

/**
 * 제품별공정별소요자재조회 (5402 / FrmPDROUItemProcMatList) — `_SPDROUItemProcMatListQuery`
 *
 * 입력(DataBlock1): FactUnit int · UMItemClass int · ProcSeq int · BOMRev nchar(2) · ProcRev int
 *   ItemName/ItemNo/Spec nvarchar(100) · MatItemName/MatItemNo/MatSpec nvarchar(100) · AssetSeq int
 * ★ `ORDER BY B.ItemNo, A.BOMRev, A.ProcRev, M.ProcNo` **있음** → 웹에서 재정렬 금지
 *   (품번-차수-공정번호 순서가 업무상 의미를 갖는다)
 * ⚠ `ProcRev`가 여기선 **int**다. 969의 `_TPDROUItemProcRev.ProcRev`는 nchar(2)였다 — 화면마다 다르다.
 *
 * ★★ **조건 없는 전체 조회는 타임아웃한다.**
 *   측정: ERP-DB-MAIN / EVDM · 2026-07-28 · READ-ONLY — 30초 초과(`MSSQL_REQUEST_TIMEOUT=30000`).
 *   `_TPDROUItemProcMat` 197,361행 × 다중 조인이라 원본 화면도 동일하다(SP가 같으므로).
 *   → 프론트는 **조건 입력을 강제**하거나 최소한 로딩·타임아웃 안내를 해야 한다.
 *   → 서버에서 조건을 강제하지는 않았다. 원본이 허용하는 조작을 웹이 막으면 동등성이 깨지기 때문이다.
 *     (5403은 같은 조건 없이도 응답한다 — 계열이 같아도 비용이 다르다)
 */
export const PD_ROU_ITEM_PROC_MAT_LIST_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdRouItemProcMatList',
  pgmSeq: 5402,
  defaultServiceSeq: 4642,
  queries: {
    list: { sp: '_SPDROUItemProcMatListQuery', dataBlock: 'DataBlock1' },
  },
  chains: {},
  writeGateEnvKey: 'PD_ROU_MAT_LIST_WRITE_ENABLED', // 미사용(조회 전용)
};

/**
 * 제품별공정별워크센터조회 (5403 / FrmPDROUItemProcWCList) — `_SPDROUItemProcWCListQuery`
 *
 * 입력(DataBlock1): FactUnit int · UMItemClass int · ProcSeq int · SMWorkcenterType int
 *   WorkCenterSeq int · ProcRev nchar(2) · BOMRev nvarchar(20) · ItemSeq int
 *   ItemName/ItemNo/Spec nvarchar(100) · IsNotReg nchar(1)
 * ★ `ORDER BY` **없음** → 웹이 정렬을 명시한다. (5402와 정반대다 — 계열이 같아도 다르다)
 * ⚠ 여기선 `ProcRev`가 nchar(2), `BOMRev`가 nvarchar(20)다. 5402와 타입이 뒤바뀌어 있다.
 * ⚠ `WorkCenterSeq` — SP 주석에 "Center의 C를 대문자로 변경 2011.10.10"이 있다. 철자 주의.
 */
export const PD_ROU_ITEM_PROC_WC_LIST_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdRouItemProcWcList',
  pgmSeq: 5403,
  defaultServiceSeq: 4643,
  queries: {
    list: { sp: '_SPDROUItemProcWCListQuery', dataBlock: 'DataBlock1' },
  },
  chains: {},
  writeGateEnvKey: 'PD_ROU_WC_LIST_WRITE_ENABLED', // 미사용
};

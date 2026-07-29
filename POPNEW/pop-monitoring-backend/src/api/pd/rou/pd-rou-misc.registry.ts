import { MetaCrudRegistry } from '../../pop/meta-crud/meta-crud.types';

/**
 * PD 조회 3화면 (생산품목 / BOM권한 / 워크센터간편) — **현재 범위: 조회만**.
 *
 * 측정: ERP-DB-MAIN / EVDM · 2026-07-29 01:17 · READ-ONLY
 * 도구: `ksystem_cli/core/prod_readonly.py` · 메타: `ksystem_cli/scripts/extract_pd_screen.py`
 * 입력 계약은 **SP 원문 `OPENXML` + `WITH` 절** 실측(화면 컨트롤 메타가 아니다).
 *
 * 저장 체인은 등록하지 않는다 — 게이트만 열려도 실행 가능해지는 상태를 만들지 않기 위해서다.
 * 쓰기는 화면별로 계약을 따로 실측한 뒤 붙인다.
 */

/**
 * 생산사업장별생산품목등록 (970 / FrmPDROUFactUnitItem) — `_SPDROUFactUnitItemQuery`
 *
 * 입력(DataBlock1): FactUnit int · ItemClass int · ItemName/ItemNo/Spec nvarchar(100) · PlanYear nchar(4)
 * ★ `ORDER BY` **없음** → 웹이 정렬을 명시한다.
 * 저장(미구현): `_SPDROUFactUnitItemCheck` → `_SPDROUFactUnitItemSave` (svc 3001)
 */
export const PD_ROU_FACT_UNIT_ITEM_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdRouFactUnitItem',
  pgmSeq: 970,
  defaultServiceSeq: 3001,
  queries: {
    list: { sp: '_SPDROUFactUnitItemQuery', dataBlock: 'DataBlock1' },
  },
  chains: {},
  writeGateEnvKey: 'PD_ROU_FACT_UNIT_ITEM_WRITE_ENABLED',
};

/**
 * BOM 권한 2화면 (4959 BOM부서별품목권한등록 / 4960 BOM품목별부서권한등록)
 *   — 조회 SP `_SPDBOMDeptAuthorityQuery` · svc 4306 공유
 *
 * ── 🔴 정정 이력 (QA R04 C-1, 2026-07-29) ──────────────────────────────────
 *   이전 판(01:17)은 *"데이터 소스는 하나 → 백엔드 조회 1개로 충분, 축 전환은 프론트 문제"*
 *   라고 적었다. **틀렸다. 그 구현은 항상 0건을 반환했다.**
 *
 *   원인: 이 SP는 `@WorkingTag`로 **GOTO 3분기**하고 **기본 경로가 없다** —
 *   ```sql
 *   IF @WorkingTag='D' GOTO Dept_Proc ELSE IF 'I' GOTO Item_Proc ELSE IF 'G' GOTO Get_Proc
 *   RETURN        -- ← 그 외 태그는 여기서 끝. 결과셋이 아예 없다
 *   ```
 *   엔진이 `workingTag:'Q'`를 하드코딩했으므로 어느 라벨도 타지 않았다.
 *   데이터가 없어서가 아니다 — `_TPDBOMDeptAuthority` 회사1 **45,806행** 실재
 *   (측정: ERP-DB-MAIN/EVDM · 2026-07-29 11:22 · READ-ONLY).
 *
 *   왜 테스트가 못 잡았나: 대조군 `direct()`에도 `'Q'`를 넘겨 **대조군이 피검체와 같은 결함을
 *   공유**했고 `toBeGreaterThan(0)`이 없어 `0 === 0`으로 초록이었다. 교훈 —
 *   ① 대조군은 피검체와 **다른 경로**여야 의미가 있다 ② 집합 동등엔 **비어있지 않음**을 반드시 붙인다.
 *
 * ── 실제 구조: 3분기 = 서로 다른 3개 조회 (SP 원문 실측) ────────────────────
 *   | tag | 라벨 | 내용 | 원천 | 컬럼 | 필터 |
 *   |---|---|---|---|---|---|
 *   | `D` | Dept_Proc | 권한 등록된 **부서** | `_TPDBOMDeptAuthority` ⋈ `_TDADept` | 3 | `ItemSeq`만 |
 *   | `I` | Item_Proc | 권한 등록된 **품목** | `_TPDBOMDeptAuthority` ⋈ 품목 4테이블 | 7 | 7종 전부 |
 *   | `G` | Get_Proc  | **전체 품목 후보**(권한 무관) | `_TDAItem` 직접 | 7 | 6종(DeptSeq 없음) |
 *
 *   화면 대응 — `G`는 "추가할 후보", `I`/`D`는 "이미 등록된 것"이다:
 *     · 4959(부서별품목): 부서 선택 → `I`(그 부서 권한 품목) + `G`(추가 후보)
 *     · 4960(품목별부서): 품목 선택 → `D`(그 품목 권한 부서) + `G`
 *   즉 **축 전환이 아니라 분기 선택**이다. 같은 SP를 쓰는 건 맞지만 "조회 1개"는 성립하지 않는다.
 *
 * 입력(DataBlock1): DeptName nvarchar(100) · DeptSeq int · ItemName nvarchar(200)
 *   · ItemNo/Spec nvarchar(100) · ItemClass int · AssetSeq int · ItemSeq int
 * ★ 세 분기 모두 `ORDER BY` **없음** → 웹이 정렬을 명시한다.
 * ⚠ `ItemName`이 여기선 **nvarchar(200)**다(다른 화면은 100). SP 선언 폭이 계약이다.
 */
export const PD_BOM_AUTHORITY_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdBomAuthority',
  pgmSeq: 4960, // 대표 PgmSeq — 4959와 SP·svc가 동일
  defaultServiceSeq: 4306,
  queries: {
    /** 권한 등록된 부서 (4960 좌측) — `@ItemSeq`로만 좁혀진다 */
    deptList: {
      sp: '_SPDBOMDeptAuthorityQuery',
      dataBlock: 'DataBlock1',
      workingTag: 'D',
    },
    /** 권한 등록된 품목 (4959 좌측) */
    itemList: {
      sp: '_SPDBOMDeptAuthorityQuery',
      dataBlock: 'DataBlock1',
      workingTag: 'I',
    },
    /** 전체 품목 후보 — 권한 테이블을 타지 않는다(`_TDAItem` 직접). 추가 대상 선택용 */
    candidateList: {
      sp: '_SPDBOMDeptAuthorityQuery',
      dataBlock: 'DataBlock1',
      workingTag: 'G',
    },
  },
  chains: {},
  writeGateEnvKey: 'PD_BOM_AUTHORITY_WRITE_ENABLED',
};

/**
 * 조회 키 → `@WorkingTag` 계약. 테스트가 이 표로 **대조군을 만든다**.
 * 여기를 고치면 반드시 SP 원문 분기와 대조하라 — 없는 tag를 쓰면 **조용히 0건**이다.
 */
export const PD_BOM_AUTHORITY_TAGS = {
  deptList: 'D',
  itemList: 'I',
  candidateList: 'G',
} as const;

/** 같은 SP를 쓰는 형제 화면 — 드리프트 테스트가 둘 다 대조한다. */
export const PD_BOM_AUTHORITY_SIBLING_PGM_SEQ = 4959;

/**
 * 제품별공정별워크센터(간편) (6611 / FrmPDROUItemProcWCSingle) — `_SPDROUItemProcWCSingleQuery`
 *
 * ★ **조회와 저장의 ServiceSeq가 다르다** — 조회 4643 / 저장 3009.
 *   조회 4643은 5403(워크센터조회)과 **같은 서비스**를 쓴다.
 *   `defaultServiceSeq`는 조회 기준 4643. 저장을 붙일 땐 3009를 step에 명시해야 한다.
 *
 * 입력(DataBlock1): FactUnit int · UMItemClass int · ItemName/ItemNo/Spec nvarchar(100)
 *   · AssyItemName/AssyItemNo/AssySpec nvarchar(100) · ProcTypeSeq int · ProcSeq int
 *   · SMWorkcenterType int · **WorkcenterSeq** int
 * ⚠ 철자 주의 — 여기는 `WorkcenterSeq`(소문자 c), 5403은 `WorkCenterSeq`(대문자 C)다.
 *   SP 주석에 "Center의 C를 대문자로 변경 2011.10.10"이 남아 있는데 이 화면은 안 바뀌었다.
 * ★ `ORDER BY M.FactUnit, C.ItemName, C.ItemNo, B.ProcNo` **있음** → 재정렬 금지.
 */
export const PD_ROU_ITEM_PROC_WC_SINGLE_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdRouItemProcWcSingle',
  pgmSeq: 6611,
  defaultServiceSeq: 4643,
  queries: {
    list: { sp: '_SPDROUItemProcWCSingleQuery', dataBlock: 'DataBlock1' },
  },
  chains: {},
  writeGateEnvKey: 'PD_ROU_WC_SINGLE_WRITE_ENABLED',
};

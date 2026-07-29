import { BadRequestException } from '@nestjs/common';
import {
  assertInt32,
  assertProvisionalDecimal,
} from '../../../pop/meta-crud/numeric-range.util';

/**
 * BOM 조회 3화면의 입력 검증.
 *
 * 설계 근거(앞선 R01~R03 QA 지적에서 확립된 원칙):
 *  - 비문자열 쿼리 파라미터는 `''`로 뭉개지 말고 **400**. 조용히 조건이 빠지면
 *    전 건이 조회되고 사용자는 "검색이 안 먹었다"고 오인한다 (R02-9).
 *  - 숫자는 NaN·INT32 범위 초과를 **400**으로. 그냥 넘기면 SQL 오류 245/248 → 500이 된다 (R02-7).
 *    범위 판정은 전사 표준 `numeric-range.util`을 쓴다(화면별 로컬 헬퍼 복붙 금지 — 총괄 판정).
 *  - 길이는 SP OPENXML WITH 절의 선언 폭을 상한으로 쓴다. `sys.columns.max_length`가 아니라
 *    **SP 파라미터 선언**이 계약이다(초과분은 OPENXML이 조용히 자른다).
 */

/** 쿼리스트링은 배열(`?a=1&a=2`)·객체(`?a[x]=1`)로 올 수 있다. 문자열만 통과시킨다. */
export function queryText(v: unknown, name: string, max: number): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') {
    throw new BadRequestException(
      `${name}: 문자열 하나여야 합니다(받은 형태: ${Array.isArray(v) ? 'array' : typeof v})`,
    );
  }
  if (v.length > max) {
    throw new BadRequestException(`${name}: 최대 ${max}자`);
  }
  return v;
}

/** 미지정이면 0(=SP가 조건 미적용으로 해석). 지정되면 INT32 검증. */
export function queryInt(v: unknown, name: string): number {
  if (v === undefined || v === null || v === '') return 0;
  if (typeof v !== 'string' && typeof v !== 'number') {
    throw new BadRequestException(`${name}: 정수여야 합니다`);
  }
  return assertInt32(Number(v), name);
}

/** 미지정이면 0 → SP가 기본값(1)으로 대체한다. 지정되면 임시 decimal 범위 검증. */
export function queryDecimal(v: unknown, name: string): number {
  if (v === undefined || v === null || v === '') return 0;
  if (typeof v !== 'string' && typeof v !== 'number') {
    throw new BadRequestException(`${name}: 숫자여야 합니다`);
  }
  return assertProvisionalDecimal(Number(v), name);
}

// ── 화면별 입력 (SP OPENXML WITH 절 실측 기준) ──────────────────────────────

/** `_SPDBOMListQuery` — DataBlock2 */
export interface BomListQuery {
  ItemNameTree: string; // nvarchar(100)
  ItemNoTree: string; // nvarchar(100)
  ItemSpecTree: string; // nvarchar(100)
  UMItemClass: number; // int
  AssetSeq: number; // int
  PlanYear: string; // nchar(4)
}

export function buildBomListQuery(q: Record<string, unknown>): BomListQuery {
  return {
    ItemNameTree: queryText(q.itemName, 'itemName', 100),
    ItemNoTree: queryText(q.itemNo, 'itemNo', 100),
    ItemSpecTree: queryText(q.spec, 'spec', 100),
    UMItemClass: queryInt(q.itemClassSeq, 'itemClassSeq'),
    AssetSeq: queryInt(q.assetSeq, 'assetSeq'),
    PlanYear: queryText(q.planYear, 'planYear', 4),
  };
}

/** `_SPDReversBOMQuery` — DataBlock1. ItemSeq 필수 */
export interface BomReversQuery {
  ItemSeq: number;
  ItemBOMRev: string; // nchar(4) — 대문자 O 주의
  StdQty: number;
}

export function buildBomReversQuery(
  q: Record<string, unknown>,
): BomReversQuery {
  const itemSeq = queryInt(q.itemSeq, 'itemSeq');
  if (itemSeq <= 0) {
    // ItemSeq 없이 호출하면 SP가 전 품목을 역전개하려 든다 — 필수로 막는다
    throw new BadRequestException('itemSeq: 필수(양의 정수)입니다');
  }
  return {
    ItemSeq: itemSeq,
    ItemBOMRev: queryText(q.itemBomRev, 'itemBomRev', 4),
    StdQty: queryDecimal(q.stdQty, 'stdQty'),
  };
}

/** `_SPDSummarizedBOMQuery` — DataBlock1. ItemSeq 필수. 철자 `ItemBomRev`(소문자 om) */
export interface BomSummarizedQuery {
  ItemSeq: number;
  ItemBomRev: string; // nchar(2)
  Qty: number;
  AssetSeq: number;
  IsGroupItem: string; // nchar(1)
}

export function buildBomSummarizedQuery(
  q: Record<string, unknown>,
): BomSummarizedQuery {
  const itemSeq = queryInt(q.itemSeq, 'itemSeq');
  if (itemSeq <= 0) {
    throw new BadRequestException('itemSeq: 필수(양의 정수)입니다');
  }
  const isGroup = queryText(q.isGroupItem, 'isGroupItem', 1);
  return {
    ItemSeq: itemSeq,
    ItemBomRev: queryText(q.itemBomRev, 'itemBomRev', 2),
    Qty: queryDecimal(q.qty, 'qty'),
    AssetSeq: queryInt(q.assetSeq, 'assetSeq'),
    IsGroupItem: isGroup === '1' ? '1' : '0',
  };
}

// ── EVDM 변형 조회 입력 (2026-07-28 추가, SP OPENXML WITH 절 실측) ──────────

/**
 * `evdm_SPDSummarizedBOMPOQuery`(2003227 발주량산정) — DataBlock1
 *
 * ── 🔴 정정 (QA R04 M-1, 2026-07-29 실측) ──────────────────────────────────
 *   이전 판은 `extends BomSummarizedQuery` + `buildBomSummarizedQuery(q)` 재사용이라
 *   **`itemSeq` 필수**를 상속했다. SP 원문을 확인하지 않고 *"표준 Summarized + 필드 2개"*
 *   라고 **가정**한 결과다. 틀렸다.
 *
 *   이 화면은 **품목 기반이 아니라 생산계획 기반**이다 (SP L117-125):
 *   ```sql
 *   DECLARE DataSets2 CURSOR FOR
 *     SELECT ItemSeq, BOMRev, SUM(prodqty) FROM _TPDMPSDailyProdPlan
 *      WHERE FactUnit = @FactUnit            -- (@X='' OR ...) 아님. **무조건 필터**
 *        AND SrtDate LIKE @DateFr + '%'
 *        AND ItemSeq IN (SELECT ItemSeq FROM _TDAItem WHERE AssetSeq = 2)
 *   …  FETCH NEXT FROM DataSets2 INTO @ItemSeq, @ItemBOMRev, @ProdQty
 *   ```
 *   `FETCH ... INTO @ItemSeq`가 **입력 ItemSeq를 덮어쓴다** → 입력값은 무시된다.
 *   따라서 실제 필수는 `FactUnit` + `DateFr`이고, `itemSeq`를 요구하면
 *   **원본 화면에서 되는 조회가 웹에서 400**이 된다(동등성 위반).
 *
 *   ⚠ `FactUnit = 0`은 "전체"가 아니라 **사업장 0번**이다 → 실질 0건.
 *     `(@X = '' OR ...)` 관용구에 익숙해진 눈으로 보면 놓친다. 화면마다 확인하라.
 *
 * 봉투에는 `ItemSeq`를 계속 싣는다 — SP `WITH` 절에 선언돼 있어 스키마를 맞춰야 한다.
 * 값이 쓰이지 않을 뿐이다.
 */
export interface BomPlanOrderQtyQuery {
  ItemSeq: number; // ★ SP가 커서로 덮어쓴다. 필수 아님
  ItemBomRev: string; // nchar(2)
  Qty: number;
  AssetSeq: number;
  IsGroupItem: string; // nchar(1)
  DateFr: string; // nchar(6) — YYYYMM. 실질 필수
  FactUnit: number; // int. 실질 필수(0은 전체가 아님)
}

export function buildBomPlanOrderQtyQuery(
  q: Record<string, unknown>,
): BomPlanOrderQtyQuery {
  const isGroup = queryText(q.isGroupItem, 'isGroupItem', 1);
  return {
    // ★ `buildBomSummarizedQuery`를 재사용하지 않는다 — 그쪽의 itemSeq 필수 검증이
    //   이 화면엔 틀리기 때문이다. 구조가 닮았다고 검증까지 상속하면 조용히 어긋난다.
    ItemSeq: queryInt(q.itemSeq, 'itemSeq'),
    ItemBomRev: queryText(q.itemBomRev, 'itemBomRev', 2),
    Qty: queryDecimal(q.qty, 'qty'),
    AssetSeq: queryInt(q.assetSeq, 'assetSeq'),
    IsGroupItem: isGroup === '1' ? '1' : '0',
    DateFr: queryText(q.dateFr, 'dateFr', 6),
    FactUnit: queryInt(q.factUnit, 'factUnit'),
  };
}

/**
 * `evdm_SPDSummarizedEBOMQuery` — ★ **DataBlock2**
 * 설계BOM은 사양·시리얼 축이 붙어 입력이 12개다.
 */
export interface BomEbomQuery {
  ItemSeq: number;
  ItemNo: string; // nvarchar(200)
  ItemBomRev: string; // nchar(2)
  Qty: number;
  AssetSeq: number;
  IsGroupItem: string; // nchar(1)
  BizUnit: string; // nvarchar(50)
  SerialNo: string; // nvarchar(200)
  SpecSeq: number;
  SpecSerl: number;
  ModelSeq: number;
  OrderInfoSeq: number;
}

export function buildBomEbomQuery(q: Record<string, unknown>): BomEbomQuery {
  const itemSeq = queryInt(q.itemSeq, 'itemSeq');
  const itemNo = queryText(q.itemNo, 'itemNo', 200);

  // ★ 설계BOM은 **ItemSeq가 아니라 ItemNo로 전개**한다 (2026-07-28 실측 정정).
  //   SP 원문: `EXEC dbo.EVDM_SPDEBOMSpread @PartNo = @ItemNo, @BIZ_GROUP = @BizUnit`
  //   원천도 ERP가 아니라 **PLM**(`EVDM_TPPLM_PART_RESULT` 477,618행 / `evdm_tpplm_part_if`)이다.
  //   초기 구현은 다른 Summarized 화면을 보고 `itemSeq` 필수로 만들었는데, 그러면
  //   itemSeq를 정확히 줘도 **항상 0건**이 나온다(실측 — 후보 30건 전부 0행).
  //   → 실질 키인 `itemNo`를 필수로 한다. `itemSeq`는 SP가 받긴 하지만 전개 키가 아니다.
  if (itemNo.length === 0) {
    throw new BadRequestException(
      'itemNo: 필수입니다(설계BOM은 품번으로 전개합니다 — EVDM_SPDEBOMSpread @PartNo)',
    );
  }
  return {
    ItemSeq: itemSeq,
    ItemNo: itemNo,
    ItemBomRev: queryText(q.itemBomRev, 'itemBomRev', 2),
    Qty: queryDecimal(q.qty, 'qty'),
    AssetSeq: queryInt(q.assetSeq, 'assetSeq'),
    IsGroupItem: queryText(q.isGroupItem, 'isGroupItem', 1) === '1' ? '1' : '0',
    BizUnit: queryText(q.bizUnit, 'bizUnit', 50),
    SerialNo: queryText(q.serialNo, 'serialNo', 200),
    SpecSeq: queryInt(q.specSeq, 'specSeq'),
    SpecSerl: queryInt(q.specSerl, 'specSerl'),
    ModelSeq: queryInt(q.modelSeq, 'modelSeq'),
    OrderInfoSeq: queryInt(q.orderInfoSeq, 'orderInfoSeq'),
  };
}

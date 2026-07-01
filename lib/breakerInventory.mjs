// breakerInventory.mjs
// 브레이커 외주 공정별 재고 — 순수 매핑 + .206 read-only 집계 쿼리.
// 확정 SQL/매핑 출처: frontend/analysis/breaker-inventory-verified.md (Task 1 .206 검증 게이트).
// compat-100 제약: TRY_CONVERT/IIF/CONCAT/STRING_AGG/STRING_SPLIT/LEAD/LAG 금지.
// 전부 파라미터 바인딩(request.input). 문자열 보간 금지. SELECT-only.
import { sql } from './db.mjs';

/** 공정 코드 → 화면 공정명. 256 가공 / 257 열처리 / 258 연삭 / 266 가공+열처리(번들). */
export const PROC_MAP = { 256: '가공', 257: '열처리', 258: '연삭', 266: '가공+열처리' };

/** 매트릭스 표시 대상 공정(번들 266은 진행중 0건이나 방어적으로 포함). */
export const PROC_SEQS = [256, 257, 258, 266];

/**
 * 완성재고(finished-stock) 가상 컬럼 키. 실제 ProcSeq가 아니라 "연삭 완료 후 자사 제품자재창고 실재고"를
 * 표시하는 화면 전용 라벨. drilldown/matrix에서 proc==='완성'으로 분기.
 */
export const COMPLETED_PROC = '완성';

/**
 * ATT 제품자재창고(자사 product/material warehouse) WHSeq.
 * 검증(.206, 2026-07-01): _TDAWH CompanySeq=1, BizUnit=5(ATT), FactUnit=4, CommissionCustSeq=0(자사),
 * IsNotUse='0', SMWHKind=8002001, WHName='ATT제품자재창고'. 유일 활성 후보(불용 2189 제외).
 * 여기 실재고 중 258(연삭) 산출 최종부품 = 완성재고.
 */
export const ATT_PRODUCT_WHSEQ = 3;

/**
 * 진행대기수량 소스 = 공정별 상이(비중첩 순차 파이프라인, 사용자 LOCKED).
 *   가공(256)  = WO 기반 (작업지시 − 생산입고), ProcSeq 256만. 266 번들도 가공 컬럼으로 접힘.
 *   열처리(257)= 미성(열처리 vendor) 외주창고 실재고.
 *   연삭(258)  = 신진(연삭 vendor) 외주창고 실재고.
 * 266은 화면 컬럼이 아니라 가공(256)으로 폴딩(초기 단계). 현재 실측 ~0건.
 */
export const PENDING_SOURCE = { 256: 'wo', 257: 'warehouse', 258: 'warehouse' };

/** 266(가공+열처리 번들) WO는 가공(256) 컬럼으로 접는다(초기 단계). */
const FOLD_PROC = { 266: 256 };

/** 기종 접두 파싱 시 제외할 부품명 토큰(부품명이 기종 자리에 온 경우 방어). */
const PART_TOKENS = new Set([
  'PISTON', 'CYLINDER', 'BACK HEAD', 'FRONT HEAD', 'F/HEAD', 'F/H', 'B/HEAD', 'B/H', 'BACK', 'FRONT',
]);

/**
 * 품명에서 4부품 별칭 분류. 한/영 혼용. 실측 '기타' 0건이나 방어용 유지.
 * @param {string} name 품명
 * @returns {'실린더'|'피스톤'|'프론트헤드'|'백헤드'|'기타'}
 */
export function classifyPart(name) {
  const raw = name || '';
  const s = raw.toUpperCase();
  if (raw.includes('실린더') || s.includes('CYLINDER')) return '실린더';
  if (raw.includes('피스톤') || s.includes('PISTON')) return '피스톤';
  if (s.includes('FRONT') || s.includes('F/HEAD') || s.includes('F/H') || raw.includes('프론트')) return '프론트헤드';
  if (s.includes('BACK') || s.includes('B/HEAD') || s.includes('B/H') || raw.includes('백헤드')) return '백헤드';
  return '기타';
}

/**
 * 258 최종부품 품번 접두를 기종키로 추출 (폴백). 예: 'AB034-0099D' -> 'AB034', 'B060-1001C' -> 'B060'.
 * XP-AB 가상 반제품 품번은 대상 아님(null).
 * @param {string} itemNo 품번
 * @returns {string|null}
 */
export function resolveModelFromItemNo(itemNo) {
  const s = (itemNo || '').trim();
  if (!s || s.toUpperCase().startsWith('XP-AB')) return null;
  const m = s.match(/^[A-Za-z]*\d+/);
  return m ? m[0].toUpperCase() : null;
}

// ── BOM 롤업 기반 기종 해석 (1차 소스, .206 검증) ──────────────────────────────
//
// 기종(model) = 반제품(AssetSeq=4)에서 BOM을 위로 타고 올라가 도달하는 **완성 브레이커 제품(AssetSeq=2)**.
//   한 반제품이 여러 기종 BOM에 쓰이므로(공유 반제품), 중복을 없애기 위해 **가장 낮은 기종 하나만** 채택한다
//   ("lowest 기종" = 기종 코드 문자열 오름차순 최소, 동률이면 완성품 품번 오름차순).
//   출처: .tmp/bom_*.py .206 롤업 검증 — 재귀 CTE == Python 파이썬 롤업 0 diff, 1,223/1,777(68.8%) 해석,
//   미상 40.2%(구 휴리스틱)→7.9%(BOM+폴백). 완성품 ItemNo에서 도면/사양 접미 제거 = 기종 코드.

/** 완성품 품번의 도면/사양 접미(설정) 세그먼트(숫자 없는 순수형). 이 세그먼트는 기종이 아님. */
const KIJONG_PURE_DRAW = new Set([
  'BA', 'NA', 'NS', 'SS', 'SL', 'SLA', 'SLB', 'TA', 'NL', 'SA',
  'VNA', 'VNL', 'VSA', 'VBA', 'VSL', 'VSLB', 'ENA', 'ENS', 'ESS', 'NLB', 'NAB', 'SSB', 'HA',
]);
/** 도면/사양(설정) 세그먼트(숫자 포함형): 선택적 3P + 영문 1~3 + 숫자 + 선택적 영문 1. 예: NS200A, NL305A, 3PNS270A. */
const KIJONG_DIGIT_DRAW = /^(?:3P)?[A-Z]{1,3}\d+[A-Z]?$/;

/**
 * 완성 브레이커 제품 품번 → 기종 코드. 도면/사양 접미('-BA.XXX', '-NS200A.XXX', ' (R)' 등)를 제거한 모델 지시자.
 * 예: 'EHB03-BA.XXX'→'EHB03', 'TF-06-BA.XXX'→'TF-06', 'TF-05H-NL305A.XXX'→'TF-05H',
 *     'EHB N505A-NS200A.XXX'→'EHB N505A', 'RHB305-VNA (R)'→'RHB305', 'AX000-0918'→'AX000-0918'.
 * @param {string} prodItemNo 완성품(AssetSeq=2) 품번
 * @returns {string|null}
 */
export function kijongFromItemNo(prodItemNo) {
  const s = (prodItemNo || '').trim();
  if (!s) return null;
  // ' (변형)' 꼬리 제거 → '.XXX'/'.HXT' 도면 꼬리 제거 → 후행 '_' 제거
  let su = s.toUpperCase().split('(')[0];
  su = su.split('.')[0].replace(/_+$/, '').trim();
  const parts = su.split('-');
  while (parts.length > 1) {
    const last = parts[parts.length - 1];
    if (KIJONG_PURE_DRAW.has(last) || KIJONG_DIGIT_DRAW.test(last)) parts.pop();
    else break;
  }
  const out = parts.join('-').trim();
  return out || null;
}

/**
 * 품명 XP-AB 접두에서 기종명 추출 (256 가공 품명이 '{기종}_{부품}가공' 형태일 때).
 * '_' 앞 토큰이 부품명이면 제외.
 * @param {string} itemName 품명
 * @param {string} itemNo 품번(XP-AB 여부 판별)
 * @returns {string|null}
 */
export function resolveModelFromItemName(itemName, itemNo) {
  const no = (itemNo || '').toUpperCase();
  const name = itemName || '';
  if (!no.startsWith('XP-AB')) return null;
  const us = name.indexOf('_');
  if (us <= 0) return null;
  const tok = name.slice(0, us).trim();
  if (!tok || PART_TOKENS.has(tok.toUpperCase())) return null;
  return tok;
}

/**
 * 하이브리드 기종 해석.
 * 우선순위: (0) BOM 롤업 기종(bomModel; 최우선, 완성품 기반) →
 *           (1) PlanNo→256 XP-AB 품명접두 map(planModel) → (2) 자기 품명 XP-AB 접두 → (3) 품번접두(258 폴백).
 * BOM에 기종이 없을 때만 기존 휴리스틱으로 폴백한다(라벨은 이전과 동일: '미상' 또는 품번 시리즈).
 * @param {{bomModel?: string|null, planModel?: string|null, itemName?: string, itemNo?: string}} args
 * @returns {string} 기종키 (미해석 시 '미상')
 */
export function resolveModel({ bomModel, planModel, itemName, itemNo }) {
  if (bomModel) return bomModel;
  if (planModel) return planModel;
  const byName = resolveModelFromItemName(itemName, itemNo);
  if (byName) return byName;
  const byNo = resolveModelFromItemNo(itemNo);
  if (byNo) return byNo;
  return '미상';
}

/** decimal/문자 → number 안전 변환. */
function num(v) {
  if (v == null) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// ── SQL 상수 (verified.md 확정) ────────────────────────────────────────────

// 1차 기종맵: PlanNo → 256 XP-AB 품명 첫 '_' 앞 토큰(부품명 제외). MODEL_RESOLVE 1차.
const SQL_MODEL_MAP = `
SELECT P.ProdPlanNo,
       MIN(CASE
             WHEN GI.ItemNo LIKE 'XP-AB-%'
              AND CHARINDEX('_', GI.ItemName) > 1
              AND LEFT(GI.ItemName, CHARINDEX('_', GI.ItemName) - 1) NOT IN
                  ('PISTON','CYLINDER','BACK HEAD','FRONT HEAD','F/HEAD','F/H','B/HEAD','B/H')
             THEN LEFT(GI.ItemName, CHARINDEX('_', GI.ItemName) - 1)
           END) AS model_name
FROM _TPDSFCWorkOrder WO
JOIN _TPDMPSDailyProdPlan P ON P.CompanySeq = WO.CompanySeq AND P.ProdPlanSeq = WO.ProdPlanSeq
JOIN _TDAItem GI ON GI.CompanySeq = WO.CompanySeq AND GI.ItemSeq = WO.GoodItemSeq
WHERE WO.CompanySeq = @CompanySeq
  AND WO.ProcSeq IN (256,257,258,266) AND ISNULL(WO.IsCancel,'0') <> '1'
  AND WO.WorkDate >= @FromDate
GROUP BY P.ProdPlanNo`;

// BOM 롤업 기종맵(1차, 최우선): 브레이커 반제품(AssetSeq=4) → 완성 제품(AssetSeq=2) 재귀 상향 롤업.
//   시드 = 진행중 브레이커 WO(256/257/258/266)의 산출품(XP-AB 또는 258 최종부품), 모두 AssetSeq=4.
//   부모(_TPDBOM.ItemSeq)로 올라가되, 부모가 제품(AssetSeq=2)이면 기록하고 그 가지는 중단.
//   반환 = (SeedSeq, ProdItemNo) — 완성품 품번. 기종 코드/최저 기종 선택은 앱단(kijongFromItemNo)에서.
//   검증(.206, 2026-07-01): 재귀 CTE == Python 롤업 0 diff, 0.7s. MAXRECURSION 가드. SELECT-only.
//   compat-100(SQL2008): 재귀 CTE 지원. 파라미터 바인딩(@CompanySeq)만.
const SQL_BOM_KIJONG = `
;WITH universe AS (
  SELECT DISTINCT WO.GoodItemSeq AS SeedSeq
  FROM _TPDSFCWorkOrder WO WITH(NOLOCK)
  JOIN _TDAItem I WITH(NOLOCK) ON I.CompanySeq=@CompanySeq AND I.ItemSeq=WO.GoodItemSeq
  WHERE WO.CompanySeq=@CompanySeq AND WO.ProcSeq IN (256,257,258,266) AND ISNULL(WO.IsCancel,'0')<>'1'
    AND (I.ItemNo LIKE 'XP-AB-%' OR WO.ProcSeq=258)
),
climb AS (
  SELECT U.SeedSeq, B.ItemSeq AS ParSeq, PA.AssetSeq AS ParAsset, 1 AS lvl
  FROM universe U
  JOIN _TPDBOM B WITH(NOLOCK) ON B.CompanySeq=@CompanySeq AND B.SubItemSeq=U.SeedSeq
  JOIN _TDAItem PA WITH(NOLOCK) ON PA.CompanySeq=@CompanySeq AND PA.ItemSeq=B.ItemSeq
  UNION ALL
  SELECT CL.SeedSeq, B.ItemSeq, PA.AssetSeq, CL.lvl+1
  FROM climb CL
  JOIN _TPDBOM B WITH(NOLOCK) ON B.CompanySeq=@CompanySeq AND B.SubItemSeq=CL.ParSeq
  JOIN _TDAItem PA WITH(NOLOCK) ON PA.CompanySeq=@CompanySeq AND PA.ItemSeq=B.ItemSeq
  WHERE CL.ParAsset<>2 AND CL.lvl < 20
)
SELECT DISTINCT CL.SeedSeq, P.ItemNo AS ProdItemNo
FROM climb CL
JOIN _TDAItem P WITH(NOLOCK) ON P.CompanySeq=@CompanySeq AND P.ItemSeq=CL.ParSeq
WHERE CL.ParAsset=2
OPTION (MAXRECURSION 32767)`;

// 가공 진행대기(WO 기반): 미입고 WO의 (지시 - 생산입고). verified.md §5. 대표 PlanNo 포함.
// ⚠ 진행대기수량 모델(LOCKED): 이 WO 기반 값은 **가공(256)+266 번들에만** 쓰인다.
//    열처리(257)/연삭(258) 진행대기는 외주창고 실재고(SQL_WH_BOYU)로 대체되므로
//    앱단(queryMatrix)에서 WO 257/258 행은 버린다(SQL은 방어적으로 전 공정 조회).
const SQL_GAGONGJUNG = `
SELECT WO.ProcSeq, GI.ItemSeq, GI.ItemNo, GI.ItemName,
       WC.WorkCenterName, WC.CustSeq, P.ProdPlanNo,
       WO.OrderQty - ISNULL(G.gq,0) AS gagongjung
FROM _TPDSFCWorkOrder WO
LEFT JOIN _TPDMPSDailyProdPlan P ON P.CompanySeq=WO.CompanySeq AND P.ProdPlanSeq=WO.ProdPlanSeq
JOIN _TDAItem GI ON GI.CompanySeq=WO.CompanySeq AND GI.ItemSeq=WO.GoodItemSeq
LEFT JOIN _TPDBaseWorkCenter WC ON WC.CompanySeq=WO.CompanySeq AND WC.FactUnit=WO.FactUnit
                               AND WC.WorkCenterSeq=WO.WorkCenterSeq
LEFT JOIN ( SELECT R.CompanySeq,R.WorkOrderSeq,R.WorkOrderSerl,SUM(G.ProdQty) gq
            FROM _TPDSFCGoodIn G JOIN _TPDSFCWorkReport R
                 ON R.CompanySeq=G.CompanySeq AND R.WorkReportSeq=G.WorkReportSeq
            GROUP BY R.CompanySeq,R.WorkOrderSeq,R.WorkOrderSerl ) G
       ON G.CompanySeq=WO.CompanySeq AND G.WorkOrderSeq=WO.WorkOrderSeq AND G.WorkOrderSerl=WO.WorkOrderSerl
WHERE WO.CompanySeq=@CompanySeq AND WO.ProcSeq IN (256,257,258,266) AND ISNULL(WO.IsCancel,'0')<>'1'
  AND (GI.ItemNo LIKE 'XP-AB-%' OR WO.ProcSeq=258)
  AND WO.WorkDate >= @FromDate
  AND WO.OrderQty > ISNULL(G.gq,0)`;

// ── 열처리·연삭 진행대기 = 외주창고 표준 실재고 (창고재고 기반) ──────────────
//
// 정의(사용자 확정, LOCKED):
//   진행대기(열처리/연삭) = 그 공정을 수행하는 vendor의 외주창고에 적재된 표준 실재고를 기종×부품별로 집계.
//   창고가 대표하는 공정 = "vendor가 수행할 다음 공정"(그 물건이 대기 중인 공정). 예) 미성외주창고(214)에
//   쌓인 '_가공' 완료 반제품은 열처리 대기 → **열처리** 컬럼에 잡힘(이름공정≠창고공정).
//   ※ vendor 공정이 가공(256)인 창고 재고는 매트릭스에 반영하지 않는다(가공 컬럼은 WO 기반).
//
// 실재고 산식 = 표준 SP `_SLGWHStockListQuery`(→ `_SLGGetInOutStock` QryType='S', 1007)의 결정적 등가식:
//   품목별 실재고 = 이월(월마감 잔량, `_TLGWHStock` @ 창고별 최초 StkYM)
//                 + Σ(InOut*Qty)  over  `_TLGInOutStock` JOIN `_TLGInOutDaily`(확정분만)  [최초월~ASOF]
//   · 음수 품목은 총계에 반영 안 함(품목별 floor<0 → 0).  · 모집단 = `_TDAItemAsset.IsQty<>'1'`(재고관리 품목).
//   · WO/XP-AB 필터 없음 — 창고의 **모든 반제품**(AX/AB/B/XB/XP-AB 등 品番 무관) 포함.
// 검증(2026-07-01 .206): WH214/219/2497에서 표준 SP와 **품목별 0 diff**로 일치(재현 스크립트 .tmp/rebuild_probe7.py).

// (1) 데이터 기반 외주창고→공정 맵.
//   외주창고 = _TDAWH(BizUnit=5 ATT, IsNotUse='0', CommissionCustSeq>0, STOCK/불용 제외).
//   각 창고 vendor(CommissionCustSeq) → 지배적 WO ProcSeq(256/257/258/266)를
//   `_TPDBaseWorkCenter.CustSeq` × `_TPDSFCWorkOrder.ProcSeq` 로 결정(주 공정 = 건수 최다).
//   검증: 214→열처리(257), 219→연삭(258), 547/213→가공(256) — verified lookup과 일치.
const SQL_WH_PROC_MAP = `
SELECT W.WHSeq,
       LTRIM(RTRIM(W.WHName)) AS WHName,
       W.CommissionCustSeq AS Vendor,
       ( SELECT TOP 1 WO.ProcSeq
           FROM _TPDBaseWorkCenter WC
           JOIN _TPDSFCWorkOrder WO
                ON WO.CompanySeq = WC.CompanySeq
               AND WO.FactUnit = WC.FactUnit
               AND WO.WorkCenterSeq = WC.WorkCenterSeq
          WHERE WC.CompanySeq = @CompanySeq
            AND WC.CustSeq = W.CommissionCustSeq
            AND WO.ProcSeq IN (256,257,258,266)
            AND ISNULL(WO.IsCancel,'0') <> '1'
          GROUP BY WO.ProcSeq
          ORDER BY COUNT(*) DESC, WO.ProcSeq ) AS ProcSeq
FROM _TDAWH W
WHERE W.CompanySeq = @CompanySeq
  AND W.BizUnit = 5
  AND W.IsNotUse = '0'
  AND W.CommissionCustSeq > 0
  AND W.WHName NOT LIKE N'%STOCK%'
  AND W.WHName NOT LIKE N'%불용%'`;

// (2) 한 외주창고의 표준 실재고 품목행(진행대기 = 열처리/연삭 소스). @WHSeq 단위로 호출.
//   반환: ItemSeq, ItemNo, ItemName, Spec(규격), 대표 PlanNo(MIN, 기종 1차 해석용), boyu(floored).
//   compat-100 안전: FULL OUTER JOIN 허용, TRY_CONVERT/IIF/STRING_* 미사용.
const SQL_WH_BOYU = `
DECLARE @FromYM NCHAR(6);
SELECT @FromYM = MIN(StkYM) FROM _TLGWHStock WITH(NOLOCK)
 WHERE CompanySeq = @CompanySeq AND WHSeq = @WHSeq;
IF @FromYM IS NULL SET @FromYM = '190001';

;WITH prev AS (
  SELECT A.ItemSeq, SUM(A.PrevQty) AS pq
  FROM _TLGWHStock A WITH(NOLOCK)
  WHERE A.CompanySeq = @CompanySeq AND A.WHSeq = @WHSeq AND A.StkYM = @FromYM
  GROUP BY A.ItemSeq
),
mov AS (
  SELECT A.ItemSeq, SUM(A.InOut * A.Qty) AS mq
  FROM _TLGInOutStock A WITH(NOLOCK)
  JOIN _TLGInOutDaily C WITH(NOLOCK)
       ON C.CompanySeq = A.CompanySeq AND A.InOutType = C.InOutType AND A.InOutSeq = C.InOutSeq
  WHERE A.CompanySeq = @CompanySeq AND A.WHSeq = @WHSeq
    AND A.InOutDate BETWEEN @FromYM + '01' AND @AsOf
  GROUP BY A.ItemSeq
),
net AS (
  SELECT ISNULL(p.ItemSeq, m.ItemSeq) AS ItemSeq,
         ISNULL(p.pq,0) + ISNULL(m.mq,0) AS q
  FROM prev p FULL OUTER JOIN mov m ON p.ItemSeq = m.ItemSeq
)
SELECT net.ItemSeq,
       B.ItemNo,
       B.ItemName,
       B.Spec,
       ( SELECT MIN(P2.ProdPlanNo)
           FROM _TPDSFCWorkOrder WO2
           JOIN _TPDMPSDailyProdPlan P2
                ON P2.CompanySeq = WO2.CompanySeq AND P2.ProdPlanSeq = WO2.ProdPlanSeq
          WHERE WO2.CompanySeq = @CompanySeq
            AND WO2.GoodItemSeq = net.ItemSeq
            AND WO2.ProcSeq IN (256,257,258,266)
            AND ISNULL(WO2.IsCancel,'0') <> '1' ) AS ProdPlanNo,
       net.q AS boyu
FROM net
JOIN _TDAItem B WITH(NOLOCK)
     ON B.CompanySeq = @CompanySeq AND B.ItemSeq = net.ItemSeq
JOIN _TDAItemAsset I WITH(NOLOCK)
     ON I.CompanySeq = @CompanySeq AND I.AssetSeq = B.AssetSeq AND I.IsQty <> '1'
WHERE net.q > 0`;

// ── 완성재고 = ATT 제품자재창고(자사) 표준 실재고 ∩ 258(연삭) 최종부품 ──────────
//
// 정의(사용자 요구): "ATT 제품자재창고에 있는 연삭공정의 품번 … 완성재고".
//   = 연삭(258)을 마친 최종 부품(반제품; CYLINDER/BACK HEAD/FRONT HEAD/PISTON, 품번 AB*/B*/AD*…)이
//     자사 제품자재창고(WHSeq=3)에 실재고로 들어와 있는 수량. 기종×부품별 집계.
//   · 실재고 산식 = SQL_WH_BOYU와 동일(표준 SP `_SLGWHStockListQuery`→`_SLGGetInOutStock` QryType='S' 등가):
//       이월(월마감 min StkYM `_TLGWHStock`) + Σ(InOut*Qty over `_TLGInOutStock`⋈`_TLGInOutDaily` 확정분).
//     품목별 음수 floor(net.q>0만), 모집단 `_TDAItemAsset.IsQty<>'1'`.
//   · WH3은 원자재/도료/로고 등 모든 품목을 담으므로, 258 WO의 산출품(GoodItemSeq)으로 **교집합**해
//     연삭 완료 부품만 남긴다. (WH3 전체 실재고 ~81K 중 258-최종부품은 195품목·~1.7K.)
//   검증(.206, 2026-07-01): 195품목/합 1,708, 4부품 전량 분류(기타 0), 품번 기종해석 195/195.
const SQL_COMPLETED = `
DECLARE @WHSeq INT = ${ATT_PRODUCT_WHSEQ};
DECLARE @FromYM NCHAR(6);
SELECT @FromYM = MIN(StkYM) FROM _TLGWHStock WITH(NOLOCK)
 WHERE CompanySeq = @CompanySeq AND WHSeq = @WHSeq;
IF @FromYM IS NULL SET @FromYM = '190001';

;WITH prev AS (
  SELECT A.ItemSeq, SUM(A.PrevQty) AS pq
  FROM _TLGWHStock A WITH(NOLOCK)
  WHERE A.CompanySeq = @CompanySeq AND A.WHSeq = @WHSeq AND A.StkYM = @FromYM
  GROUP BY A.ItemSeq
),
mov AS (
  SELECT A.ItemSeq, SUM(A.InOut * A.Qty) AS mq
  FROM _TLGInOutStock A WITH(NOLOCK)
  JOIN _TLGInOutDaily C WITH(NOLOCK)
       ON C.CompanySeq = A.CompanySeq AND A.InOutType = C.InOutType AND A.InOutSeq = C.InOutSeq
  WHERE A.CompanySeq = @CompanySeq AND A.WHSeq = @WHSeq
    AND A.InOutDate BETWEEN @FromYM + '01' AND @AsOf
  GROUP BY A.ItemSeq
),
net AS (
  SELECT ISNULL(p.ItemSeq, m.ItemSeq) AS ItemSeq,
         ISNULL(p.pq,0) + ISNULL(m.mq,0) AS q
  FROM prev p FULL OUTER JOIN mov m ON p.ItemSeq = m.ItemSeq
),
g258 AS (
  SELECT DISTINCT WO.GoodItemSeq
  FROM _TPDSFCWorkOrder WO WITH(NOLOCK)
  WHERE WO.CompanySeq = @CompanySeq AND WO.ProcSeq = 258 AND ISNULL(WO.IsCancel,'0') <> '1'
)
SELECT net.ItemSeq,
       B.ItemNo,
       B.ItemName,
       B.Spec,
       ( SELECT MIN(P2.ProdPlanNo)
           FROM _TPDSFCWorkOrder WO2 WITH(NOLOCK)
           JOIN _TPDMPSDailyProdPlan P2 WITH(NOLOCK)
                ON P2.CompanySeq = WO2.CompanySeq AND P2.ProdPlanSeq = WO2.ProdPlanSeq
          WHERE WO2.CompanySeq = @CompanySeq
            AND WO2.GoodItemSeq = net.ItemSeq
            AND WO2.ProcSeq IN (256,257,258,266)
            AND ISNULL(WO2.IsCancel,'0') <> '1' ) AS ProdPlanNo,
       net.q AS completed
FROM net
JOIN g258 ON g258.GoodItemSeq = net.ItemSeq
JOIN _TDAItem B WITH(NOLOCK)
     ON B.CompanySeq = @CompanySeq AND B.ItemSeq = net.ItemSeq
JOIN _TDAItemAsset I WITH(NOLOCK)
     ON I.CompanySeq = @CompanySeq AND I.AssetSeq = B.AssetSeq AND I.IsQty <> '1'
WHERE net.q > 0`;

/**
 * PlanNo→기종명 1차 맵을 조회한다.
 * @returns {Promise<Map<string,string>>}
 */
async function fetchModelMap(pool, companySeq, fromDate) {
  const r = await pool.request()
    .input('CompanySeq', sql.Int, companySeq)
    .input('FromDate', sql.NVarChar(8), fromDate)
    .query(SQL_MODEL_MAP);
  const map = new Map();
  for (const row of r.recordset) {
    if (row.model_name && String(row.model_name).trim()) {
      map.set(row.ProdPlanNo, String(row.model_name).trim());
    }
  }
  return map;
}

/**
 * BOM 롤업 기종맵(ItemSeq→기종) 조회. 1차 기종 소스(최우선).
 * SQL(재귀 CTE)은 (SeedSeq, ProdItemNo) 쌍을 반환 — 한 반제품이 여러 완성품에 도달할 수 있다.
 * 앱단에서 완성품 품번→기종 코드(kijongFromItemNo) 변환 후, **가장 낮은 기종**(코드 오름차순, 동률이면 품번 오름차순)
 * 하나만 채택해 반제품당 단일 기종으로 확정한다(중복 제거).
 * @param {import('mssql').ConnectionPool} pool
 * @param {number} companySeq
 * @returns {Promise<Map<number,string>>} ItemSeq → 기종키(단일값)
 */
async function fetchBomKijongMap(pool, companySeq) {
  const r = await pool.request()
    .input('CompanySeq', sql.Int, companySeq)
    .query(SQL_BOM_KIJONG);
  // 반제품별 후보 (기종코드, 완성품품번) 누적 → 최저 기종 선택.
  const cand = new Map(); // itemSeq → {kijong, prodNo} (현재 최저)
  for (const row of r.recordset) {
    const seed = Number(row.SeedSeq);
    const prodNo = String(row.ProdItemNo || '');
    const kij = kijongFromItemNo(prodNo);
    if (!kij) continue;
    const cur = cand.get(seed);
    // 최저 = 기종 코드 오름차순 최소, 동률이면 완성품 품번 오름차순 최소
    if (!cur || kij < cur.kijong || (kij === cur.kijong && prodNo < cur.prodNo)) {
      cand.set(seed, { kijong: kij, prodNo });
    }
  }
  const map = new Map();
  for (const [seed, v] of cand) map.set(seed, v.kijong);
  return map;
}

/** YYYYMMDD(오늘) — ASOF 기준일. 표준 실재고 조회 상한. */
function asOfToday() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/**
 * 데이터 기반 외주창고→공정 맵을 조회한다.
 * @returns {Promise<Array<{whSeq:number, whName:string, vendor:number, proc:number}>>}
 *   proc(=vendor 지배 공정)이 없는(WO 미보유) 창고는 제외 — 공정 컬럼에 매핑 불가.
 */
async function fetchWarehouseProcMap(pool, companySeq) {
  const r = await pool.request()
    .input('CompanySeq', sql.Int, companySeq)
    .query(SQL_WH_PROC_MAP);
  const out = [];
  for (const row of r.recordset) {
    const proc = row.ProcSeq == null ? null : Number(row.ProcSeq);
    if (!proc || !PROC_MAP[proc]) continue; // vendor 공정 미확정 창고 제외
    out.push({
      whSeq: Number(row.WHSeq),
      whName: String(row.WHName || '').trim(),
      vendor: Number(row.Vendor),
      proc,
    });
  }
  return out;
}

/**
 * 매핑된 외주창고들의 표준 실재고 품목행을 창고별로 조회해 평탄화한다.
 * 각 행에 그 창고의 vendor 공정(proc)과 창고명(whName)을 부여한다.
 * @returns {Promise<Array<{itemSeq:number, itemNo:string, itemName:string, spec:string, prodPlanNo:string|null, boyu:number, proc:number, whSeq:number, whName:string}>>}
 */
async function fetchBoyuRows(pool, companySeq, whProcMap) {
  const asOf = asOfToday();
  const perWh = await Promise.all(
    whProcMap.map((wh) =>
      pool.request()
        .input('CompanySeq', sql.Int, companySeq)
        .input('WHSeq', sql.Int, wh.whSeq)
        .input('AsOf', sql.NVarChar(8), asOf)
        .query(SQL_WH_BOYU)
        .then((r) => r.recordset.map((row) => ({
          itemSeq: Number(row.ItemSeq),
          itemNo: row.ItemNo,
          itemName: row.ItemName,
          spec: row.Spec || '',
          prodPlanNo: row.ProdPlanNo || null,
          boyu: num(row.boyu),
          proc: wh.proc,
          whSeq: wh.whSeq,
          whName: wh.whName || '',
        })))
    )
  );
  return perWh.flat();
}

/**
 * ATT 제품자재창고(자사)의 완성재고 품목행(258 연삭 최종부품 ∩ 표준 실재고)을 조회한다.
 * @returns {Promise<Array<{itemSeq:number, itemNo:string, itemName:string, spec:string, prodPlanNo:string|null, completed:number, whName:string}>>}
 */
async function fetchCompletedRows(pool, companySeq) {
  const asOf = asOfToday();
  const r = await pool.request()
    .input('CompanySeq', sql.Int, companySeq)
    .input('AsOf', sql.NVarChar(8), asOf)
    .query(SQL_COMPLETED);
  return r.recordset.map((row) => ({
    itemSeq: Number(row.ItemSeq),
    itemNo: row.ItemNo,
    itemName: row.ItemName,
    spec: row.Spec || '',
    prodPlanNo: row.ProdPlanNo || null,
    completed: num(row.completed),
    whName: 'ATT제품자재창고',
  }));
}

/**
 * 기종×부품×공정 진행대기수량 매트릭스 (공정별 단일 지표).
 * 진행대기 소스는 공정별로 다름(비중첩 순차 파이프라인, LOCKED):
 * - 가공(256)  = WO 기반(지시-생산입고), ProcSeq 256만. 266 번들 WO도 가공(256)으로 폴딩.
 * - 열처리(257)= 미성(열처리 vendor) 외주창고 표준 실재고.
 * - 연삭(258)  = 신진(연삭 vendor) 외주창고 표준 실재고.
 * WO의 257/258 행과 vendor 공정=256인 창고재고는 매트릭스에서 제외한다(중복 방지).
 * @param {import('mssql').ConnectionPool} pool
 * @param {{companySeq?: number, factUnit?: number, fromDate?: string}} opts
 *   fromDate: 가공 WO 진행중 스코프 하한(YYYYMMDD). 기본 ''(전체). 창고재고는 as-of이라 무관.
 * @returns {Promise<{cells: Array<{model,part,proc,procName,pendingQty}>, summary: Array<{proc,procName,pendingQty}>}>}
 */
export async function queryMatrix(pool, opts = {}) {
  const companySeq = opts.companySeq ?? 1;
  const fromDate = opts.fromDate ?? ''; // 전체(하한 없음) — 사용자 결정(LOCKED)

  // BOM 롤업 기종맵(1차) + PlanNo 기종맵(폴백) + 외주창고→공정 맵을 병렬로.
  const [bomMap, modelMap, whProcMap] = await Promise.all([
    fetchBomKijongMap(pool, companySeq),
    fetchModelMap(pool, companySeq, fromDate),
    fetchWarehouseProcMap(pool, companySeq),
  ]);

  // 가공 진행대기(WO) + 열처리/연삭 진행대기(외주창고 실재고) + 완성재고(자사 제품자재창고 실재고).
  const [gj, boyuRows, completedRows] = await Promise.all([
    pool.request()
      .input('CompanySeq', sql.Int, companySeq)
      .input('FromDate', sql.NVarChar(8), fromDate)
      .query(SQL_GAGONGJUNG),
    fetchBoyuRows(pool, companySeq, whProcMap),
    fetchCompletedRows(pool, companySeq),
  ]);

  // (기종|부품|공정) → 단일 진행대기수량 셀 누적
  const cellMap = new Map();
  const keyOf = (model, part, proc) => model + '' + part + '' + proc;
  const cellFor = (model, part, proc) => {
    const k = keyOf(model, part, proc);
    let c = cellMap.get(k);
    if (!c) {
      c = { model, part, proc, procName: PROC_MAP[proc] || String(proc), pendingQty: 0 };
      cellMap.set(k, c);
    }
    return c;
  };

  // 가공(256) 진행대기 = WO 기반. ProcSeq 256만 채택, 266은 256으로 폴딩. 257/258 WO 행은 버림.
  for (const r of gj.recordset) {
    const proc = FOLD_PROC[r.ProcSeq] ?? r.ProcSeq;
    if (PENDING_SOURCE[proc] !== 'wo') continue; // 열처리/연삭 WO 행 제외(창고재고로 대체)
    const model = resolveModel({
      bomModel: bomMap.get(Number(r.ItemSeq)),
      planModel: modelMap.get(r.ProdPlanNo),
      itemName: r.ItemName,
      itemNo: r.ItemNo,
    });
    const part = classifyPart(r.ItemName);
    cellFor(model, part, proc).pendingQty += num(r.gagongjung);
  }

  // 열처리(257)·연삭(258) 진행대기 = 외주창고 표준 실재고. proc = 창고 vendor 공정(대기 중인 다음 공정).
  for (const r of boyuRows) {
    if (PENDING_SOURCE[r.proc] !== 'warehouse') continue; // vendor 공정=가공(256) 창고재고 제외
    const model = resolveModel({
      bomModel: bomMap.get(Number(r.itemSeq)),
      planModel: modelMap.get(r.prodPlanNo),
      itemName: r.itemName,
      itemNo: r.itemNo,
    });
    const part = classifyPart(r.itemName);
    cellFor(model, part, r.proc).pendingQty += num(r.boyu);
  }

  const cells = Array.from(cellMap.values());

  // 공정별 요약(단일 진행대기수량 총합)
  const sumMap = new Map();
  for (const c of cells) {
    let s = sumMap.get(c.proc);
    if (!s) { s = { proc: c.proc, procName: c.procName, pendingQty: 0 }; sumMap.set(c.proc, s); }
    s.pendingQty += c.pendingQty;
  }
  const summary = Array.from(sumMap.values()).sort((a, b) => a.proc - b.proc);

  // 완성재고 = 자사 제품자재창고(WH3) 실재고 ∩ 258 최종부품. (기종|부품) → 수량 맵.
  //   가공/열처리/연삭 셀과 동일한 resolveModel/classifyPart로 키를 맞춰 연삭 셀 옆에 정렬된다.
  //   기존 cells 는 손대지 않는다(가공/열처리/연삭 UNCHANGED).
  const completedMap = new Map();
  const compKey = (model, part) => model + '|' + part;
  let completedTotal = 0;
  for (const r of completedRows) {
    const model = resolveModel({
      bomModel: bomMap.get(Number(r.itemSeq)),
      planModel: modelMap.get(r.prodPlanNo),
      itemName: r.itemName,
      itemNo: r.itemNo,
    });
    const part = classifyPart(r.itemName);
    const q = num(r.completed);
    completedMap.set(compKey(model, part), (completedMap.get(compKey(model, part)) || 0) + q);
    completedTotal += q;
  }
  // 화면 소비용 배열([{model, part, completedQty}]) — Map 직렬화 회피.
  const completed = Array.from(completedMap.entries()).map(([k, v]) => {
    const sep = k.indexOf('|');
    return { model: k.slice(0, sep), part: k.slice(sep + 1), completedQty: v };
  });

  // 완성재고 요약(밴드 chip용). proc='완성' 가상 항목.
  const completedSummary = { proc: COMPLETED_PROC, procName: '완성재고', pendingQty: completedTotal };

  return { cells, summary, completed, completedSummary };
}

// 가공(256) 드릴다운: WO를 PlanNo 순으로. verified 경로. 부품/기종은 앱에서 후처리.
// 266(가공+열처리 번들)도 가공 컬럼으로 접히므로 IN (256,266)으로 조회.
const SQL_TRACE = `
SELECT P.ProdPlanNo, GI.ItemSeq, GI.ItemNo, GI.ItemName, WC.WorkCenterName, WC.CustSeq,
       WO.OrderQty, ISNULL(RP.ok,0) AS okQty, ISNULL(G.gq,0) AS goodInQty, WO.WorkDate, WO.ProcSeq
FROM _TPDSFCWorkOrder WO
LEFT JOIN _TPDMPSDailyProdPlan P ON P.CompanySeq=WO.CompanySeq AND P.ProdPlanSeq=WO.ProdPlanSeq
JOIN _TDAItem GI ON GI.CompanySeq=WO.CompanySeq AND GI.ItemSeq=WO.GoodItemSeq
LEFT JOIN _TPDBaseWorkCenter WC ON WC.CompanySeq=WO.CompanySeq AND WC.FactUnit=WO.FactUnit
                               AND WC.WorkCenterSeq=WO.WorkCenterSeq
LEFT JOIN ( SELECT CompanySeq,WorkOrderSeq,WorkOrderSerl,SUM(OKQty) ok FROM _TPDSFCWorkReport
            GROUP BY CompanySeq,WorkOrderSeq,WorkOrderSerl ) RP
       ON RP.CompanySeq=WO.CompanySeq AND RP.WorkOrderSeq=WO.WorkOrderSeq AND RP.WorkOrderSerl=WO.WorkOrderSerl
LEFT JOIN ( SELECT R.CompanySeq,R.WorkOrderSeq,R.WorkOrderSerl,SUM(G.ProdQty) gq
            FROM _TPDSFCGoodIn G JOIN _TPDSFCWorkReport R
                 ON R.CompanySeq=G.CompanySeq AND R.WorkReportSeq=G.WorkReportSeq
            GROUP BY R.CompanySeq,R.WorkOrderSeq,R.WorkOrderSerl ) G
       ON G.CompanySeq=WO.CompanySeq AND G.WorkOrderSeq=WO.WorkOrderSeq AND G.WorkOrderSerl=WO.WorkOrderSerl
WHERE WO.CompanySeq=@CompanySeq AND WO.ProcSeq IN (256,266) AND ISNULL(WO.IsCancel,'0')<>'1'
  AND GI.ItemNo LIKE 'XP-AB-%'
  AND WO.WorkDate >= @FromDate
  AND WO.OrderQty > ISNULL(G.gq,0)
ORDER BY P.ProdPlanNo DESC`;

/**
 * 가공(256) 셀 드릴다운: (기종·부품)에 걸린 미입고 WO를 PlanNo 단위로 반환.
 * 공정으로만 DB 필터, 부품/기종은 앱에서 classifyPart/resolveModel 후처리 필터.
 * @returns {Promise<{rows: Array}>}
 */
async function queryWorkOrderTrace(pool, companySeq, model, part, proc, fromDate) {
  const [bomMap, modelMap] = await Promise.all([
    fetchBomKijongMap(pool, companySeq),
    fetchModelMap(pool, companySeq, fromDate),
  ]);

  const r = await pool.request()
    .input('CompanySeq', sql.Int, companySeq)
    .input('FromDate', sql.NVarChar(8), fromDate)
    .query(SQL_TRACE);

  const rows = [];
  for (const w of r.recordset) {
    const rowPart = classifyPart(w.ItemName);
    if (part && rowPart !== part) continue;
    const rowModel = resolveModel({
      bomModel: bomMap.get(Number(w.ItemSeq)),
      planModel: modelMap.get(w.ProdPlanNo),
      itemName: w.ItemName,
      itemNo: w.ItemNo,
    });
    if (model && rowModel !== model) continue;
    const orderQty = num(w.OrderQty);
    const goodInQty = num(w.goodInQty);
    rows.push({
      kind: 'wo',
      prodPlanNo: w.ProdPlanNo,
      itemNo: w.ItemNo,
      itemName: w.ItemName,
      workCenterName: w.WorkCenterName || '',
      custSeq: w.CustSeq ?? null,
      orderQty,
      okQty: num(w.okQty),
      goodInQty,
      pendingQty: Math.max(0, orderQty - goodInQty),
      workDate: w.WorkDate || '',
      model: rowModel,
      part: rowPart,
      proc,
      procName: PROC_MAP[proc] || String(proc),
    });
  }
  return { rows };
}

/**
 * 열처리(257)·연삭(258) 셀 드릴다운: 외주창고 표준 실재고 품목행(품번/품명/규격/수량/창고).
 * PlanNo 단위 추적은 향후 과제 — 현재는 품목 레벨. 부품/기종은 앱에서 후처리 필터.
 * @returns {Promise<{rows: Array}>}
 */
async function queryWarehouseTrace(pool, companySeq, model, part, proc, fromDate) {
  const [bomMap, modelMap, whProcMap] = await Promise.all([
    fetchBomKijongMap(pool, companySeq),
    fetchModelMap(pool, companySeq, fromDate),
    fetchWarehouseProcMap(pool, companySeq),
  ]);
  // 대상 공정 vendor 창고만 조회.
  const targetWh = whProcMap.filter((wh) => wh.proc === proc);
  const boyuRows = await fetchBoyuRows(pool, companySeq, targetWh);

  const rows = [];
  for (const b of boyuRows) {
    const rowPart = classifyPart(b.itemName);
    if (part && rowPart !== part) continue;
    const rowModel = resolveModel({
      bomModel: bomMap.get(Number(b.itemSeq)),
      planModel: modelMap.get(b.prodPlanNo),
      itemName: b.itemName,
      itemNo: b.itemNo,
    });
    if (model && rowModel !== model) continue;
    rows.push({
      kind: 'warehouse',
      itemNo: b.itemNo,
      itemName: b.itemName,
      spec: b.spec || '',
      qty: num(b.boyu),
      pendingQty: num(b.boyu),
      whName: b.whName || '',
      prodPlanNo: b.prodPlanNo || null,
      model: rowModel,
      part: rowPart,
      proc,
      procName: PROC_MAP[proc] || String(proc),
    });
  }
  // 수량 내림차순.
  rows.sort((a, b) => b.qty - a.qty);
  return { rows };
}

/**
 * 완성재고(완성) 셀 드릴다운: ATT 제품자재창고(자사) 실재고 품목 행(품번/품명/규격/수량/창고).
 * 258 최종부품 ∩ WH3 실재고. 부품/기종은 앱에서 후처리 필터(matrix와 동일 로직).
 * @returns {Promise<{rows: Array}>}
 */
async function queryCompletedTrace(pool, companySeq, model, part) {
  const [bomMap, completedRows] = await Promise.all([
    fetchBomKijongMap(pool, companySeq),
    fetchCompletedRows(pool, companySeq),
  ]);

  const rows = [];
  for (const b of completedRows) {
    const rowPart = classifyPart(b.itemName);
    if (part && rowPart !== part) continue;
    const rowModel = resolveModel({
      bomModel: bomMap.get(Number(b.itemSeq)),
      planModel: null, // 완성재고는 품번 기준 기종키(연삭 셀과 동일한 폴백 경로)
      itemName: b.itemName,
      itemNo: b.itemNo,
    });
    if (model && rowModel !== model) continue;
    rows.push({
      kind: 'warehouse',
      itemNo: b.itemNo,
      itemName: b.itemName,
      spec: b.spec || '',
      qty: num(b.completed),
      pendingQty: num(b.completed),
      whName: b.whName || 'ATT제품자재창고',
      prodPlanNo: b.prodPlanNo || null,
      model: rowModel,
      part: rowPart,
      proc: COMPLETED_PROC,
      procName: '완성재고',
    });
  }
  rows.sort((a, b) => b.qty - a.qty);
  return { rows };
}

/**
 * 셀 드릴다운 — 공정에 따라 소스 분기.
 * - 가공(256): WO 행(생산계획번호/외주처/지시/실적/입고/진행대기).
 * - 열처리(257)·연삭(258): 외주창고 실재고 품목 행(품번/품명/규격/수량/창고).
 * - 완성(완성재고): 자사 제품자재창고 실재고 품목 행(품번/품명/규격/수량/창고).
 * @param {import('mssql').ConnectionPool} pool
 * @param {{companySeq?: number, model: string, part: string, proc: number|string, fromDate?: string}} opts
 * @returns {Promise<{rows: Array}>}
 */
export async function queryTrace(pool, opts = {}) {
  const companySeq = opts.companySeq ?? 1;
  const { model, part } = opts;
  const fromDate = opts.fromDate ?? '';

  // 완성재고 가상 컬럼 — ProcSeq 아님. 문자열 '완성'으로 분기.
  if (String(opts.proc) === COMPLETED_PROC) {
    return queryCompletedTrace(pool, companySeq, model, part);
  }

  const proc = FOLD_PROC[Number(opts.proc)] ?? Number(opts.proc);
  if (PENDING_SOURCE[proc] === 'warehouse') {
    return queryWarehouseTrace(pool, companySeq, model, part, proc, fromDate);
  }
  return queryWorkOrderTrace(pool, companySeq, model, part, proc, fromDate);
}

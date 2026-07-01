# 브레이커 외주 공정별 재고 — .206 검증 게이트 산출물 (Task 1)

> 작성 2026-07-01 · 대상 = **.206 프로덕션 EVDM** (`ERP-DB-MAIN` / DB `EVDM` / compat **100**) · READ-ONLY 검증
> 검증 스크립트: `.tmp/gate_*.py` (pymssql, `%s` 파라미터). 모든 수치는 실측(2026-07-01 기준 스냅샷).
> 이 문서는 Task 2~6(API/UI)이 소비하는 **확정 SQL·매핑·기종 목록**이다.

---

## 요약 (결론 먼저)

| 항목 | 결정 |
|------|------|
| **보유분 소스** | **후보 A = `_TLGInOutStock` 물류 원장 현재고** (`SUM(InOut*Qty)`, 음수 floor). 후보 B(로트플로우)는 **음수 발생·구조적 결함 → 폐기**. |
| **기종 해석** | 1차 = PlanNo의 **256(가공) XP-AB 품명 접두**(`{기종}_{부품}가공`, `_` 분리) → 같은 PlanNo 전 공정 전파. **커버리지 60%(284/483 plan)**. 2차(폴백) = **258 최종부품 품번 접두(품번 시리즈)** — 잔여 199 중 186(93%) 커버. **최종 기종키 정의는 사용자 확인 필요(아래 §3).** |
| **부품 별칭** | 4부품 매핑이 **100% 커버**(433개 중 **'기타' 0건**). |
| **연삭 완료(WIP 제외)** | 물리적으로 확인됨 — 256/257 반제품은 **외주창고**, 258 최종부품은 **제품창고**에 적재됨. |

---

## 1. 보유분(on-hand at process) 소스 결정

### 1.1 후보 비교 (실측)

**후보 A — `_TLGInOutStock` 물류 원장 현재고** (품목별 부호합).
`InOut` 도메인 = {`1`(입고), `-1`(출고)} → 현재고 = `SUM(InOut*Qty)`. `InOutDate`는 `YYYYMMDD`(8자).

**후보 A' — `_TESMGInOutStock` (ES 원가 원장)** — 동일 산식.

**후보 B — SFC 로트플로우** = `GoodIn(X) − GoodIn(다음 공정)`.

진행중 로트 실측 (item 549981 = `XP-AB EHB03UB_CYLINDER가공`, plan `AT202606150031` 등):

| 품목 | A(`_TLGInOutStock`) | A'(`_TESMGInOutStock`) | 비고 |
|------|------|------|------|
| 553418 XP-AB EHB008UB_CYLINDER가공 | 9 | 9 | 일치 |
| 553419 XP-AB CYLINDER_열처리 | 33 | 33 | 일치 |
| 549981 XP-AB EHB03UB_CYLINDER가공 | 37 | 37 | 일치 |
| 814909 AB034-0099D CYLINDER(연삭 최종) | **29** | **0** | **불일치** — LG=제품창고 실물, ESMG=원가마감 0 |
| 596993 AB034-0113B FRONT HEAD(연삭 최종) | 26 | 10 | 불일치 |

**후보 B 결과 (plan `AT202606150031`)**:
```
proc=256 gin=0  nxt_gin=0   boyu_B=0
proc=257 gin=0  nxt_gin=15  boyu_B=-15   ← 음수!
proc=258 gin=15 nxt_gin=0   boyu_B=15
```

### 1.2 결정 = **후보 A (`_TLGInOutStock`)** — 음수 floor 적용

**근거 (한 줄):** 후보 B는 중간 반제품(256/257)에 정식 SFC 생산입고가 누락된 채 최종(258)만 입고되는 실데이터 패턴 때문에 **`열처리 보유 = 0−15 = −15`** 같은 음수를 대량 생성 → 비음수 요구 위반·현실 미반영. 후보 A는 물류 실물 원장으로 전 품목 사실상 비음수(진행중 433품목 중 음수 8품목=1.8%, 전부 저품번 레거시 PISTON)이며, 보유분이 **명확한 외주처 창고**에 정확히 적재된다.

- `_TLGInOutStock` vs `_TESMGInOutStock`: 반제품(256/257)은 두 원장이 일치. 최종부품(258)은 LG=실물(제품창고), ESMG=원가마감(0으로 소진 처리)로 갈림. **물리적 실물 재고 모니터링 목적 → LG 채택.** (`_TESMGInOutStock`은 원가 관점이라 보유분 표시에 부적합.)
- **외주창고 검증** (256/257 반제품 현재고 적재 위치):
  `ATT 신진외주창고`(WH219)=1469, `ATT 미성외주창고`(WH214)=1247, `ATT 지큐외주창고`(WH2497)=1 → 전부 외주창고. (신진=연삭, 미성=열처리, 지큐/조광=가공 외주처와 일치.)

### 1.3 연삭(258) 보유분 = 완료품(제품창고), WIP 아님 — R3 물리 검증

258 최종부품 현재고는 **제품창고에만** 적재된다 (외주창고 0):
```
WH=3    ATT제품자재창고            onhand=1208
WH=886  ATT 부품판매창고(해외STOCK)  onhand=13
WH=2189 ATT 제품자재창고_불용        onhand=1
```
→ **연삭 입고완료 = 제품창고 입고 = WIP 종료(R3).** 화면상 "연삭 보유분"은 **완성되어 출고 대기 중인 최종부품 재고**(공정 중간재가 아님)로 해석해야 함. 가공/열처리 보유분(외주창고 반제품 = 진짜 공정 대기재고)과 **의미가 다름** → UI/사용자 확인 시 명시 필요.

### 1.4 확정 SQL — `MATRIX_BOYU` (compat-100 안전)

품목→공정은 **1:1**(진행중 품목 0건이 복수 ProcSeq에 매핑 = 애매성 없음). 따라서 공정 차원은 "그 품목을 만든 WO의 ProcSeq"에서 온다.

```sql
-- MATRIX_BOYU: 진행중 브레이커 산출품목의 물류 원장 현재고(보유분).
-- 앱에서 ItemSeq→(공정,부품,기종) 매핑 후 (기종×부품×공정) 집계.
-- params: @CompanySeq(=1), @FromDate(YYYYMMDD, 진행중 스코프 하한)
;WITH itm AS (
  SELECT WO.GoodItemSeq AS ItemSeq, WO.ProcSeq,
         MAX(GI.ItemNo) AS ItemNo, MAX(GI.ItemName) AS ItemName
  FROM _TPDSFCWorkOrder WO
  JOIN _TDAItem GI ON GI.CompanySeq = WO.CompanySeq AND GI.ItemSeq = WO.GoodItemSeq
  WHERE WO.CompanySeq = @CompanySeq
    AND WO.ProcSeq IN (256,257,258,266)
    AND ISNULL(WO.IsCancel,'0') <> '1'
    AND WO.WorkDate >= @FromDate
    AND (GI.ItemNo LIKE 'XP-AB-%' OR WO.ProcSeq = 258)
  GROUP BY WO.GoodItemSeq, WO.ProcSeq
),
oh AS (
  SELECT s.ItemSeq, SUM(s.InOut * s.Qty) AS onhand
  FROM _TLGInOutStock s
  JOIN (SELECT DISTINCT ItemSeq FROM itm) i ON i.ItemSeq = s.ItemSeq
  WHERE s.CompanySeq = @CompanySeq
    AND s.InOutDate <= CONVERT(char(8), GETDATE(), 112)
  GROUP BY s.ItemSeq
)
SELECT itm.ItemSeq, itm.ProcSeq, itm.ItemNo, itm.ItemName,
       CASE WHEN ISNULL(oh.onhand,0) > 0 THEN oh.onhand ELSE 0 END AS boyu   -- 음수 floor
FROM itm
LEFT JOIN oh ON oh.ItemSeq = itm.ItemSeq;
```

실측 집계 (2026-01-01 이후 진행중, floor 적용):

| 공정 | 보유분(floored) | 원장 raw | 품목수 |
|------|------|------|------|
| 256 가공 | 1,247 | 1,247 | 136 |
| 257 열처리 | 1,475 | 1,475 | 137 |
| 258 연삭(제품) | 1,262 | 1,222 | 160 |

> raw≠floored는 258뿐(1222→1262) = 음수 8품목이 floor로 0 처리됨. **음수 floor는 필수.**

> ⚠ **이중계산 경계(R6/spec §8-6):** 보유분(입고완료 원장) 과 가공중(미입고 WO) 은 시점상 배타적(입고 순간 가공중→보유분 전환)이라 원칙적으로 중복 없음. 단 원장은 "현재 실물", 가공중은 "미입고 WO"라 소스가 달라 완벽 배타 보장은 로트 단위 추적 필요 → Task 7 정합성 스모크에서 재확인.

---

## 2. 부품 별칭 매핑 — 100% 커버, '기타' 0건

진행중 브레이커 산출품목 **433개(distinct)** 전수 분류 결과:

| 부품 | 매핑 별칭 | 실측 품목수 |
|------|----------|------|
| 실린더 | `실린더`, `CYLINDER` | 109 |
| 피스톤 | `피스톤`, `PISTON` | 110 |
| 프론트헤드 | `프론트`, `FRONT`, `F/HEAD`, `F/H` | 110 |
| 백헤드 | `백헤드`, `BACK`, `B/HEAD`, `B/H` | 104 |
| **기타** | (해당 없음) | **0** |

→ plan Task 3의 `classifyPart` 로직 그대로 사용 가능. 실 품명은 영문 대문자(`CYLINDER`, `BACK HEAD`, `FRONT HEAD`, `PISTON`) 위주이며 256/257 XP-AB는 `{기종}_{부품}가공` / `{부품}_열처리` 형태. **'기타' 처리 로직은 방어용으로만 유지(실측 0건).**

---

## 3. 기종 해석 — 커버리지 60%, 폴백 필요 (⚠ 사용자 확인)

### 3.1 실데이터 사실 (design 전제 일부 정정)

- **256(가공) XP-AB 품명만** 기종 접두를 가짐: `EHB03UB_CYLINDER가공`, `EH50_BACK HEAD가공` (`_` 로 분리).
- **257(열처리) XP-AB 품명엔 기종 없음**: `CYLINDER_열처리`, `FRONT HEAD_열처리`. → design §3.3의 "가공/열처리 XP-AB 접두" 중 **열처리는 틀림, 가공만 맞음.**
- **258(연삭) 최종부품 품명엔 기종 없음**: `CYLINDER`, `BACK HEAD`, `PISTON` (design과 일치).
- **일부 256 품명은 기종조차 없음**: `PISTON_가공`, `CYLINDER_가공` (기종 접두 자리에 부품명) → 이 PlanNo는 이름 파싱으로 기종 해석 불가.
- **`_TDAItem.ModelSeq` = 전 품목 0** (모델 FK 미적재) → `_TDAModel` 마스터 폴백 **불가**.
- **258 품번 접두(품번 시리즈)** = `AB062`, `B136`, `B252`, `AB034`… → **258 전 품목 100% 보유**. 품번접두↔기종명은 대체로 1:1이나 일부 다:1 (예 `AB062`→EHB06UB/EH06I, `AB008`→EHB008UB/EHB008 = 동일 사이즈 서브변형).

### 3.2 커버리지 (실측, 2026 진행중 483 plan)

| 방법 | 해석 plan | 커버리지 |
|------|------|------|
| 1차: 256 XP-AB 기종접두(부품명 토큰 제외) | 284 | **60.0%** |
| 잔여 미해석 | 199 | 40.0% |
| └ 그 중 258 품번접두 폴백 가능 | 186 | (잔여의 93%) |
| **1차 + 258 품번접두 폴백 합산** | ~470 | **~97%** |

미해석 199건은 거의 전부 **PISTON 전용 plan**(256 품명이 `PISTON_가공`) 이라 이름 파싱 한계.

### 3.3 확정 규칙 — `MODEL_RESOLVE` (2단계)

```sql
-- MODEL_RESOLVE (1차): PlanNo별 기종 = 그 PlanNo의 256 XP-AB 품명에서 첫 '_' 앞 토큰
--                       (단, 부품명 토큰이면 제외)
-- params: @CompanySeq(=1), @FromDate
SELECT P.ProdPlanNo,
       MIN(CASE
             WHEN GI.ItemNo LIKE 'XP-AB-%'
              AND CHARINDEX('_', GI.ItemName) > 1
              AND LEFT(GI.ItemName, CHARINDEX('_', GI.ItemName) - 1) NOT IN
                  ('PISTON','CYLINDER','BACK HEAD','FRONT HEAD','F/HEAD','F/H','B/HEAD')
             THEN LEFT(GI.ItemName, CHARINDEX('_', GI.ItemName) - 1)
           END) AS model_name
FROM _TPDSFCWorkOrder WO
JOIN _TPDMPSDailyProdPlan P ON P.CompanySeq = WO.CompanySeq AND P.ProdPlanSeq = WO.ProdPlanSeq
JOIN _TDAItem GI ON GI.CompanySeq = WO.CompanySeq AND GI.ItemSeq = WO.GoodItemSeq
WHERE WO.CompanySeq = @CompanySeq
  AND WO.ProcSeq IN (256,257,258,266) AND ISNULL(WO.IsCancel,'0') <> '1'
  AND WO.WorkDate >= @FromDate
GROUP BY P.ProdPlanNo;

-- MODEL_RESOLVE (2차 폴백): 1차 NULL인 PlanNo는 258 최종부품 품번 접두(첫 '-' 앞 문자+숫자 블록)를
--   기종키로 사용. 앱단에서 정규식/문자열로 추출 (예: 'AB034-0099D' -> 'AB034', 'B060-1001C' -> 'B060').
--   compat-100에 STRING_SPLIT 없음 → 앱(JS)에서 처리 권장:  itemNo.match(/^[A-Za-z]*\d+/)[0]
```

**⚠ 사용자 결정 필요 (R5/R7 핵심):**
1. 행 라벨 기종을 **기종명(EHB03UB)** 으로 할지 **품번 시리즈(AB034)** 로 할지 — 품번 시리즈가 100% 커버·안정적이나 사람이 덜 친숙. **권장: 258 품번접두를 1차 그룹키로, 기종명을 표시 라벨로(가능할 때) 병기.**
2. `AB062`→EHB06UB/EH06I 같은 다:1은 품번접두 기준으로 묶으면 한 행에 2 기종 혼재. 허용 여부 확인.

---

## 4. 권위 기종 목록 (사용자 확인용) — 256 XP-AB 기종명 기준

2026 진행중 plan 기준 distinct 기종명 **38종** (미해석 199 plan 별도). 활성 plan 수 내림차순:

| 기종 | 활성 plan | 기종 | 활성 plan | 기종 | 활성 plan |
|------|------|------|------|------|------|
| EHB13 | 16 | EHB008UB | 11 | EH24 | 5 |
| EHB25 | 16 | EHB50 | 11 | EH06 | 5 |
| EHB04 | 15 | EHB008 | 9 | EH22 | 4 |
| EHB05UB | 14 | EH06I | 9 | EHB02 | 4 |
| EHB06 | 14 | EHB10UB | 9 | EHB04H | 4 |
| EHB30 | 13 | EHB17 | 9 | EHB40 | 4 |
| EHB10 | 12 | EHB03UB | 9 | TF-03 | 4 |
| EHB01 | 12 | EHB03 | 6 | TF-55 | 3 |
| EHB04HUB | 11 | EH50 | 6 | EH40 | 3 |
| EHB06UB | 11 | TF-04 | 6 | EH05 | 3 |
| EH24I | 11 | EH31 | 5 | EH10 | 2 |
| | | | | EH02 | 2 |
| | | | | EH04 | 2 |
| | | | | EHB05 | 2 |
| | | | | EH01 | 1 |
| | | | | EHB N505A | 1 |

- **(미해석) 199 plan** = 대부분 PISTON 전용 plan → 258 품번접두 폴백으로 해석 (예: `AB034`, `AB057`, `B170`, `B202`, `B252` …).
- 기종 계열: **EHBxx**(우진 브레이커 표준), **EHxx / EHxxI**(구/변형), **TF-xx**(별도 시리즈). 사이즈 = 뒤 숫자(03=3톤급 등, 추정 — 확정 아님).

**→ 사용자 확인 요청 항목:** (a) 위 38 기종이 표시 대상으로 맞는지, (b) 미해석(PISTON) plan을 품번접두로 묶는 방식 승인 여부, (c) 행 그룹키(기종명 vs 품번시리즈).

---

## 5. 참조 — `MATRIX_GAGONGJUNG` (가공중, 기검증)

```sql
-- 가공중 = 미입고 WO의 (지시 - 생산입고), SFC 경로, 미취소.
-- params: @CompanySeq(=1) [+ 선택: @FromDate WorkDate 하한]
SELECT WO.ProcSeq, GI.ItemSeq, GI.ItemNo, GI.ItemName, WC.WorkCenterName, WC.CustSeq,
       P.ProdPlanNo, WO.OrderQty - ISNULL(G.gq,0) AS gagongjung
FROM _TPDSFCWorkOrder WO
JOIN _TPDMPSDailyProdPlan P ON P.CompanySeq=WO.CompanySeq AND P.ProdPlanSeq=WO.ProdPlanSeq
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
  AND WO.OrderQty > ISNULL(G.gq,0);
```

실측 가공중 (날짜 하한 없음, 전 open WO):

| 공정 | 가공중 | WO |
|------|------|------|
| 256 가공 | 5,096 | 306 |
| 257 열처리 | 6,872 | 479 |
| 258 연삭 | 13,648 | 1,145 |
| **합계** | **25,616** | 1,930 |

> spec §4/§7의 "18,230"은 `WorkDate>=시작일` 필터 적용치. 날짜 하한 유무로 합계가 달라짐 →
> **Task 3 matrix API는 `@FromDate` 스코프를 파라미터화**하고 기본값을 사용자와 합의(예: 최근 N개월 or 전체).

---

## 6. 스키마 검증 노트 (실측)

- `_TLGInOutStock` (19 cols): `InOut`(int, {1,-1}), `Qty`(decimal), `WHSeq`(int), `ItemSeq`, `InOutDate`(nchar 8=YYYYMMDD). 행 39.1M.
- `_TESMGInOutStock` (25 cols): `InOut`, `Qty`, `ItemSeq`, `FactUnit`, `CustSeq`, `GoodItemSeq`. WHSeq 없음(FactUnit 스코프). 원가 원장.
- `_TDAWH`(창고 마스터): `WHSeq`, `WHName`, `SMWHKind`. 외주창고 kind=8002001.
- `_TDAItem`: `ModelSeq`(전 브레이커 0), `Spec`(품번+치수 텍스트), `ItemName`.
- `_TDAModel` 존재하나 브레이커 품목이 참조 안 함(ModelSeq=0).
- 품목→공정 매핑 애매성 = **0건** (한 품목은 한 ProcSeq).

---

## 7. 남은 불확실성 / 리스크 (명시)

1. **기종 행 그룹키 (최고 우선)** — 기종명(60% 커버) vs 품번시리즈(100%). 사용자 확정 전 화면 행 라벨 미정. §3.3/§4 참조.
2. **가공중 날짜 스코프** — 하한 유무로 합계 25,616↔18,230. `@FromDate` 기본값 사용자 합의 필요.
3. **보유분 이중계산 경계** — 원장(실물) vs 가공중(미입고 WO) 시점 배타성. Task 7 로트 단위 정합성 스모크로 재확인.
4. **연삭 보유분 의미** — 258은 제품창고 완료재고(공정 대기재 아님). 가공/열처리 보유분(외주창고)과 의미 상이 → UI 툴팁/설명 필요.
5. **번들(266 가공+열처리)** — 진행중 266 WO 0건(현재 미사용). 규칙 미검증. 데이터 유입 시 재확인.
6. **음수 원장 8품목** — 저품번 레거시 PISTON. floor로 0 처리. 근본 원인(개시재고 불일치)은 범위 외.
7. **다:1 품번접두** — `AB062`→2기종 등. 품번접두 그룹 시 한 행 복수 기종 혼재.

---

## 부록 A. 검증 스크립트 목록 (.tmp, read-only)
`gate_smoke.py`(접속·compat), `gate_schema.py`(원장 스키마), `gate_inflight.py`(InOut 도메인·진행중 로트),
`gate_lotchain.py`(멀티공정 로트), `gate_boyu_compare.py`(후보 A/A'/B 비교), `gate_ledger_probe.py`(원장 창고 분해·LG vs ESMG),
`gate_wh.py`(창고 분포·비음수), `gate_item_proc.py`(품목-공정 애매성·음수품목), `gate_model.py`~`gate_model3.py`(기종 커버리지),
`gate_modelseq.py`(ModelSeq/마스터), `gate_parts.py`(부품 분류), `gate_final.py`(기종목록·보유/가공중 집계), `gate_scope*.py`(창고 배치·폴백).

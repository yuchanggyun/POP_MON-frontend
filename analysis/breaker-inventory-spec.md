# 브레이커 외주 공정별 재고 모니터링 — 시스템 명세서

> 작성: 2026-07-02 · 갱신: 2026-07-03 (R1/R2/R3 기록잔재 규칙 + C1 실증/기록만 분리 + RC8b 하류완결) · 대상 독자: 유지보수 개발자 / ERP 운영자 / 검증자
> 코드: `frontend/lib/breakerInventory.mjs`(엔진) · `frontend/pages/process-inventory/`(UI) · `frontend/pages/api/process-inventory/`(API)
> 검증 이력: 레드팀 감사 `.tmp/redteam/INTEGRITY_REPORT.md` · 데이터모델 검증 `frontend/analysis/breaker-inventory-verified.md`
> 화석(기록잔재) 판정: `.tmp/fossil/FOSSIL_VERDICT.md` · 창고 실물 대사: `.tmp/fossil/WAREHOUSE_RECON.md`
> 연삭 갭 판정(C1/RC8b 근거): `.tmp/ys/YEONSAK_VERDICT.md` (+ BASIS_COMPARE.md / GAP_LOTS.md / YEONSAK_BRIDGE.md — 3렌즈 bit-exact)
> 관련 커밋: `0e39cd8`(초기) → `d921641`(재정의+감사수정) → `27f49bd`(성능)

---

## 1. 목적 / 업무 배경

브레이커(어태치먼트) **4대 핵심부품 — 실린더 · 피스톤 · 프론트헤드 · 백헤드** — 는
**가공 → 열처리 → 연삭** 3개 외주 공정을 거쳐 반제품이 완성된다. 각 공정은 서로 다른
외주업체(워크센터)가 수행하며, 물량은 "다음 공정 업체 창고"로 이동하며 진행된다.

기존에는 공정별 재고를 수기로 관리 → **실시간 파악 불가, 출고/생산계획 수립 지연**.
이 화면은 ERP(K-System) 데이터만으로 공정별 진행대기수량·금액을 실시간 조회하게 한다.
**조회 전용**(입력 기능 없음), DB는 **READ-ONLY**로만 접근한다.

### 핵심 도메인 규칙 (업무 오너 확정)
1. 로트 = **생산계획번호(ProdPlanNo)**. 한 PlanNo가 공정별 여러 ProdPlanSeq로 분할된다
   (루트 = 연삭 최종부품 계획, 자식 = 가공/열처리 반제품 계획).
2. 공정 순서: 소재 − 가공 − 열처리 − 연삭. **소재는 투입자재로 취급, 화면 미표시.**
3. POP식 작업시작/종료 플래그가 없으므로 "가공중"을 단정할 수 없다 →
   지표 명칭은 **진행대기수량** ("업체에 재고가 이동해 있고 아직 다음 단계로 넘어가지 않은 수량").
4. **연삭품번은 리비전(끝자리 알파벳)별로 분리** 표시한다. 절대 base로 합치지 않는다.
5. 모든 연삭품번(이력 있는 것 전부)을 표현해야 한다 — 진행대기 0이어도 행 존재
   ("활동 없는 품번 숨기기" 토글로 기본은 숨김).

---

## 2. 화면 구성과 의도

```
[요약 밴드]  가공 → 열처리 → 연삭 → 완성재고   (각: 진행대기수량 / 단독·누적금액)
[필터]      기종 / 부품 4종 체크 / 외주처 / 활동없는품번 숨기기 토글 / 기록잔재 포함 토글(기본 OFF)
[매트릭스]  행 = 기종 › 파워셀품번 › 연삭품번(리비전) › 부품   (헤더 sticky 고정)
            열 = 가공 | 열처리 | 연삭 | 완성재고
[드릴다운]  셀 클릭 → 생산계획번호별 추적 패널
```

| 요소 | 의도 |
|---|---|
| 기종 | 어떤 브레이커 모델의 부품인지 (출고 계획의 기준 축) |
| 파워셀품번 | 4부품을 하나로 묶는 상위 조립체 — "이 파워셀을 만들 수 있는가"를 한눈에 |
| 연삭품번 | 관리 단위(=완성 반제품 품번). 리비전별 분리 — 리비전마다 도면/호환성이 다름 |
| 가공 셀 | `워크센터명 : 수량` 다중 라인 — 가공은 복수 업체에 분산되므로 업체별 표시 (실증/기록만 분리 비대상 — 창고 매핑 없음) |
| 열처리/연삭 셀 | **주 숫자 = 실행가능(실증)** — 외주창고 실물이 뒷받침하는 수량. 초과분은 `기록만 m` 서브라인(감춤 금지). 업무 규칙(사용자 확정 2026-07-03): "실제 창고에 존재하는 수량만큼만 작업이 진행 가능하다" — 실행가능 대기의 상한은 창고 실물 (§3.1d C1) |
| 컬럼 서브헤더 (열처리/연삭) | `실행가능(실증) / 기록만 · 금액(실증)` — 셀 주 금액도 실증수량 기준, 전체 대기 기준 총액은 툴팁 |
| 요약 카드 (열처리/연삭) | 주 숫자 = 실증 합(= `warehouseActual.matchQty` 와 구조적 동치), 서브 = `기록만 m` + 창고실물·장부실증 배지. 연삭 카드 툴팁에 불용(2300) 실물·실증 기여분(≈141) 분리 경고 |
| 단독금액 | 수량 × **이 공정** 외주단가 ("내 단가" — 이 공정에 지불할 금액) |
| 누적금액 | 수량 × (**가공부터 이 공정까지** 단가 합) — 대기 물량에 이미 투입된 총 외주비 |
| 미가격 N | 단가 미등록 수량 — 0원으로 섞지 않고 명시 (금액 과소표시 방지) |
| 완성재고 | 연삭까지 완료되어 자사 제품자재창고에 있는 실물 재고 + **재고금액**(누적단가×수량) |
| 창고실물 배지 (열처리/연삭 카드) | 그 공정 대기 실물이 앉는 외주창고(열처리=미성 214+불용 2299, 연삭=신진 219+지큐 2497+불용 2300) 표준 실재고와 화면 대기수량의 **품목단위 대조** — `창고실물 N · 일치 P%`. 차이는 대부분 SCM 실적 기록시차 → 일치율 급락 = 기록지연 경보. 툴팁에 창고별 분해 |
| 드릴다운 `실물` 컬럼 + `실물0` 배지 | 이전공정품번의 외주창고 현재 실재고(열처리/연삭 행만). **0인데 진행대기>0** = 실물은 이미 다음 공정으로 갔는데 이 공정 실적(입고) 미기록 후보 lot — 화면에서 즉시 식별(MISUNG_BRIDGE B1 갭 해소 루프) |

---

## 3. 데이터 정의 (핵심 공식)

### 3.1 진행대기수량 — 생산계획(PlanNo) 흐름 기준
로트(생산계획 체인, 연삭품번 리비전)별로 계산 후 셀로 합산한다.

```
지시256 = Σ 작업지시수량(가공+266번들 WO, 취소 제외)   ── 266 지시는 가공 컬럼 귀속
g256   = Σ 생산입고(가공) + Σ 생산입고(266번들)  ── 취소 지시라도 '실물 입고'는 집계 (M1 보정)
g257   = Σ 생산입고(열처리) + Σ 생산입고(266번들)  ── [R1] 266 입고는 열처리 크레딧도 됨
g258   = Σ 생산입고(연삭)

[단조 보정 — 중간공정 입고 미기록으로 인한 유령대기 제거 (C1/C2 보정)]
g257' = max(g257, g258)        # 연삭입고가 있으면 열처리는 끝난 것
g256' = max(g256, g257')       # 열처리입고가 있으면 가공은 끝난 것

가공   진행대기 = max(0, 지시256 − g256')
열처리 진행대기 = max(0, g256' − g257')
연삭   진행대기 = max(0, g257' − g258)
```
- floor(max 0)는 **보정 이후** 적용. 원시 음수 규모는 `negativeReport`로 전량 노출(M7).
- **불변식(검증 게이트): 모든 셀 값 == Σ(그 셀 드릴다운 행의 진행대기)** — 수량·단독·누적 각각,
  기록잔재 토글 ON/OFF **양쪽 상태 모두**에서 성립.

### 3.1a R1 — 266 번들 입고 = 열처리 크레딧 (2026-07-03, 무조건 적용)
`_TPDBaseProcess` 실측으로 266 = **"ATT 외주가공+열처리" 번들 공정** 확정(FOSSIL_VERDICT Lens B/C).
266 WO의 생산입고는 가공과 열처리를 **한 번에 통과**한 물리적 기록이므로:
- **입고**: 가공(폴드)과 열처리 **양쪽 크레딧** (`g257eff = g257 + g266`).
- **지시/대표행**: 현행대로 가공(256) 컬럼 귀속 유지.
- 효과: 구식 폴드(입고를 가공에만)가 제조하던 **가짜 열처리대기 6,664 소멸**, 상당량이 연삭대기로
  이동(물리적으로 연삭 대기였던 물량 — 266 GoodItemSeq=연삭품번). 266 방식은 2011~13에만 운영.
  이것으로 INTEGRITY_REPORT Q1(266 귀속) 결정 완료.

### 3.1b R2/R3 — 기록잔재(fossil) 분리 (2026-07-03, 전 컬럼 일관 적용)
2011~13년 생산계획 잔재가 진행대기의 대부분을 차지하던 문제(FOSSIL_VERDICT: 실물은 97~98% 소진
확인)를 lot 분류로 해결한다. **분리이지 삭제가 아님** — 수량은 `fossilReport`로 항상 노출.

| 규칙 | 정의 (lot = 연삭품번×PlanNo) | 사유 코드 |
|---|---|---|
| **R2 취소마감** | 수취(256/266 입고) > 0 전량이 `IsCancel='1'` WO 귀속 **AND** 하류(257/258) WO 기록 전무 | `cancelled` |
| **R3 방치** | R2 아님 + 전 WO(취소 포함, 전 공정)의 **최대 WorkDate ≤ 2013-12-31** | `aged` |

- 기본 뷰(`includeFossil=false`): fossil lot 은 cells/summary/드릴다운에서 **일관 제외**
  (가공·열처리·연삭 전 컬럼). UI 토글 **"기록잔재 포함"**(기본 OFF) ON 시 포함 집계 +
  셀 `잔재 N` 표기 + 드릴다운 행 `잔재` 배지.
- **R3 컷은 2013 고정.** 2022~24 "제2화석층"(연삭 2,935개)은 실물 혼재율 ~36%라 자동 숨김 절대 금지
  — rolling 컷 확장 시 실물 1,044개 오은닉 실측(WAREHOUSE_RECON w4). WorkDate 전무 lot 도 aged
  판정 금지(현행 WIP 오분류 방지).
- 근거 체인: FOSSIL_VERDICT §iv 권장 3단 규칙 → WAREHOUSE_RECON 4변형 lot 단위 재구현으로
  창고 실물 대비 검증(열처리 실증률 8.6%→60.3%, 규칙이 실물 재고를 잘못 감춘 사례 ≈10개/0.3%뿐).

### 3.1c 총량 (2026-07-03 실측, 라이브 스냅샷)
| 뷰 | 가공 | 열처리 | 연삭 | 완성재고 |
|---|---|---|---|---|
| 종전(폴드+잔재 포함, ~07-02) | 5,652 | 10,276 | 9,215 | 1,708 |
| R1만(=토글 ON, 잔재 포함) | 5,652 | 3,612 | 15,879 | 1,708 |
| 기본 뷰(R1+R2+R3, ~07-03 오전) | 4,722 | 1,450 | 5,965 | 1,708 |
| **기본 뷰(R1+R2+R3+RC8b, 07-03 오후)** | 4,921* | 1,450 (실증 908) | **3,958 (실증 2,521)** | 1,933* |
- R1은 열처리→연삭으로 이동만 시키므로 3컬럼 총합 25,143 불변. R2/R3 분리량: 가공 930 /
  열처리 2,162 / 연삭 9,914 (lot 기준 cancelled 114 / aged 520). RC8b 분리량: 연삭 2,007 (187 lots).
- (*) 가공 4,722→4,921 / 완성 1,708→1,933 은 규칙 변경이 아니라 라이브 드리프트·불용창고 스캔 포함
  (07-03 사용자 지시 2189 등) 반영 수치 — RC8b/C1 은 가공·완성재고에 영향 없음(실측 불변 확인).
- 창고 실물 대사(07-03): 열처리 1,450 vs 미성 계열(214+2299) 939 → 실증 908 (장부실증 62.6%),
  연삭 3,958 vs 신진 계열(219+2497+2300) 2,615 → 실증 2,521 (장부실증 63.7%, RC8b 분리 전 42.3%).
  잔여 기록만 = 현행(2025~26) 기록시차 1,168 + 슬리피지 269 — 분리 금지, '실물부족' 배지로 운영 표출.

### 3.1d C1 — 실증(실행가능)/기록만 분리 표기 (2026-07-03, 열처리·연삭)
업무 규칙(사용자 확정): **"실제 창고에 존재하는 수량만큼만 작업이 진행 가능하다"** — 실행가능
대기의 상한은 창고 실물. 기준(basis)은 plan-flow 유지(창고실물 기준 전환은 기각 —
lot 귀속 75% 불가·불변식 파괴·운영신호 소멸, `BASIS_COMPARE.md` §4~6), 대신 셀 내 분리 표기.
```
품목(이전공정품번)별 외주창고 실물(STAGE_WH, 불용 포함)을 그 품목의 lot 들에
newest-first 로 배분:  lot lastTouch desc → PlanNo desc → key desc  (결정적)
row.backedQty = 배분량(≤ pendingQty), row.paperQty = pendingQty − backedQty
셀/카드 = Σ(rows) — 불변식: cell.backedQty == Σ(rows.backedQty), backed+paper == pending
```
- **newest-first 근거**: FIFO 소비 하에서 잔존 실물은 최신 lot 귀속 가정 (YEONSAK_VERDICT
  Caveat ② — lot 귀속은 구조적 근사이나 품목 합계 Σbacked = min(실물, Σ대기) 는 가정 무관
  정확 = `warehouseActual.matchQty` 와 구조적 동치, 검증 게이트).
- 주 금액(단독/누적)도 실증수량 기준 `backedAmount`/`backedCumAmount` 를 병행 산출해 전면 표기,
  전체 대기 기준 총액은 툴팁/서브 유지. 단가 정책(결정적 리졸버·0원 블렌드 금지)은 §3.2 그대로.
- 가공(256)은 창고 매핑이 없어(소재 미추적) 분리 비대상 — `backedQty=null`, 기존 표기 유지.
- 드릴다운: 행별 실증/기록만 컬럼 + 현행(lastTouch ≥ 2025) `paperQty>0` 행에 **'실물부족' 배지**
  (실물0 배지와 구분 — SCM 실적 기록 독촉 루프, 제3화석층 형성 차단).

### 3.1e RC8b — 기록잔재(하류완결 `downstream`) 자동분리 (2026-07-03, 연삭 258 한정)
연삭 갭 3렌즈 판정(`YEONSAK_VERDICT.md` §3, `GAP_LOTS.md` §3)의 채택 규칙. lot(연삭품번×PlanNo)의
연삭대기가 다음 3조건을 **모두** 만족하면 '기록잔재(하류완결)' 로 분리:
1. **증거충분(E1s∪E2s)**: 그 연삭품번의 완성창고(WH3+불용 5개) 도착(E1) 또는 파워셀 조립소비
   (`_TPDSFCMatinput`, E2)가 lot 최종활동일 '이후' lot 전량 이상 실측 — 물량이 연삭을 물리적으로
   통과한 증거 (분리 사유 감사 추적: `fossilReport` + lot별 e1After/e2After).
2. **era 가드**: lot 최종활동(lastTouch) ≤ `2024-12-31` — 2025~26 현행 gap(1,168)은 닫히는 중인
   기록시차라 자동 분리 금지(운영신호 보존).
3. **실물 하한 보전(floor)**: 품목 내 오래된 lot 부터 분리하되 잔존 장부가 그 품목 실물 아래로
   내려가는 분리는 skip(lot 원자성) — **오분리(실물 은닉) 0 을 구조적으로 보장** (matched 2,521
   전량 보존 실측). 나이브 증거 규칙(RC1~3)·era 단독(RC0)은 오분리 1,185~2,081 실측으로 금지.
- 실측(07-03): 분리 2,007 / 187 lots (연대: 2022 756 / 2023 516 / 2024 386 / 2014~21 349) →
  연삭 기본뷰 5,965 → **3,958**.
- R2/R3 와 동일 문법(분리이지 삭제 아님, `includeFossil` 토글 복구, fossilReport 항상 노출,
  드릴다운 `잔재(하류완결)` 배지). **단 lot 전체가 아니라 연삭(258) 컬럼 기여분만 분리** — 같은
  lot 의 가공/열처리 대기는 유지. 열처리(257)는 대응 증거 조작화가 verdict 에 미정의라 RC8b
  미적용(R2/R3 만) — 향후 미성 브리지 기반 별도 판정 필요.

### 3.2 금액
```
단독금액 = 진행대기수량 × 이공정 단가
누적단가(공정 X) = Σ (가공..X 각 공정의 단가)      # UPSTREAM_PROCS = {256:[], 257:[256], 258:[256,257]}
누적금액 = 진행대기수량 × 누적단가                  # 단, 상류 단가 하나라도 없으면 그 수량은
                                                    # 누적에서 제외하고 unpricedQty로 별도 집계 (C5)
완성재고 재고금액 = 완성재고수량 × (가공+열처리+연삭 누적단가)
```

**단가 결정 규칙 (결정적 — C4/C6/M8 보정)**: `_TPDOSPPriceItem`에서
`CustSeq(업체) + ItemSeq(그 공정 산출품목) [+ ProcSeq]` 매칭, 유효기간
`StartDate ≤ 기준일 ≤ EndDate`, `IsStop <> '1'` 필터 후 **최신 StartDate 우선, 동률이면 MIN(Price)**.
무순서 폴백(arr[0]) 금지. 매트릭스와 드릴다운이 **동일 리졸버**를 사용한다(발산 금지).

### 3.3 완성재고
`ATT제품자재창고(WHSeq=3, _TDAWH, 자사)` **+ ATT 불용창고들**(2026-07-03 사용자 지시:
2189 제품자재_불용 / 2299 미성외주_불용 / 2300 신진외주_불용 / 2354 부품배관_불용 / 2885 서비스_불용)의
표준 실재고(이월+입고−출고, **창고×품목별** 음수 floor) ∩ 연삭(258) 산출품목.
표준 창고재고조회(`_SLGWHStockListQuery→_SLGGetInOutStock`) 재현 공식.
- **불용창고분은 총계에 포함하되 `disusedQty`로 분리 표기** (셀 `불용 N` 서브라인, 밴드 "불용 N개 포함",
  드릴다운 행에 창고명). 실측(07-03): 완성재고 1,708(WH3) + 225(2189) = 1,933.
- **외주 불용창고(2299/2300)의 가공·열처리 산출품(재공 33+173개)** 은 대기 컬럼(plan-flow)과
  이중계상 금지 — `disusedWipReport`(API)와 밴드 "외주불용 재공 N개 별도"로만 노출.

### 3.4 분류 축
| 축 | 소스 | 규칙 |
|---|---|---|
| 기종 | 연삭품번 ItemSeq → `_TDAItemClass.UMItemClass` → `_TDAUMinor.MinorName` | 품목분류 마스터 등록 기종. 커버 99%+. 미등록 시 생산계획 가공품명 접두 폴백 |
| 파워셀품번 | `_TPDBOM`에서 연삭품번을 SubItemSeq로 소비하는 부모 중 품명 `%POWER CELL%` | 복수면 대표 1개(결정적 선택) |
| 부품 | classifyPart(연삭품번 자신의 품명) | 실린더/CYLINDER · 피스톤/PISTON · 프론트헤드/FRONT HEAD·F/Head · 백헤드/BACK HEAD |
| 리비전 | 품번 끝자리 알파벳 (`B032-1001J` → J) | 분리 표시. `_F01`형 접미도 독립 리비전 |

---

## 4. 데이터 소스 (ERP 테이블) 와 핵심 쿼리

**DB**: `172.18.100.206:14233 / EVDM` (SQL Server, **호환성 100** — `TRY_CONVERT/IIF/CONCAT/STRING_AGG` 사용 금지).
접속정보 `frontend/.env.local` (DB_HOST/DB_PORT/DB_USER/DB_PW/DB_NAME). **SELECT 전용.**

### 4.1 생산계획 체인 (SQL_PLAN_PROC — 엔진의 중심, `lib/breakerInventory.mjs`)
```
_TPDMPSDailyProdPlan  루트: SMSource=6054001(수주생산), 품목 AssetSeq=4(반제품) = 연삭품번
_TPDDailyProdPlanSemiPlan  루트 ProdPlanSeq ← 자식 SemiProdPlanSeq (가공/열처리 반제품 계획)
_TPDSFCWorkOrder      WO (키 WorkOrderSeq+WorkOrderSerl, ProcSeq, OrderQty, WorkCenterSeq,
                      GoodItemSeq, WorkDate, IsCancel, FactUnit=4, CompanySeq=1)
_TPDSFCWorkReport     작업실적 → _TPDSFCGoodIn 생산입고 (조인 WorkReportSeq, ProdQty)
_TPDBaseProcess       공정코드: 256 ATT외주가공 / 257 ATT외주열처리 / 258 ATT외주연삭 / 266 번들
_TPDBaseWorkCenter    워크센터 (키 CompanySeq+FactUnit+WorkCenterSeq, CustSeq→_TDACust=외주업체)
```
- 3-arm 구조: ① 자식계획의 256/257 WO ② **루트 직결 258 WO** ③ 자식 없는 루트의 직결 WO.
  ⚠ 258을 자식 경유로 조인하면 자식 fan-out(루트당 2~510개)으로 **수량이 배수 부풀려짐** — 반드시 루트 직결.
- 필터: `FactUnit=4`, `CompanySeq=1`. EXISTS(SemiPlan)·in-flight 필터는 **의도적으로 없음**
  (자식 없는 루트/완료 로트도 표현 — C3/M2/M3 보정).
- 행 단위로 `procItemNo/procItemName`(그 공정 산출품목) 을 내려 드릴다운에서 공정품번 표시.

### 4.2 완성재고 (SQL_COMPLETED)
`_TLGInOutStock`(물류 원장, InOut ±1×Qty) + `_TLGWHStock`(이월) 을 **연삭(258) 산출품목으로
선제 한정 후** 집계 (WHSeq=3). ⚠ 전 품목 집계 후 조인하면 2.6M행 스캔으로 ~3.7초 → 슬리밍 필수(27f49bd).

### 4.3 단가 (SQL_OSP_PRICE 계열)
`_TPDOSPPrice/_TPDOSPPriceItem`: CustSeq, ItemSeq, ProcSeq, Price, StartDate/EndDate, IsStop.
가공 = WO의 워크센터 업체 + GoodItem + WorkDate 유효. 열처리/연삭 = 창고 vendor + 공정 산출품목 + 당일 유효.

### 4.4 기종/파워셀/창고
`_TDAItemClass`+`_TDAUMinor`(기종), `_TPDBOM`(파워셀; 부모 ItemSeq/자식 SubItemSeq),
`_TDAWH`(창고; CommissionCustSeq>0=외주창고, =0=자사). 외주창고↔공정: 미성214=열처리, 신진219/지큐2497=연삭.

> ⚠ 알려진 함정: `_TPDOSPDelv*`(외주납품/입고)는 **브레이커 미사용**(2025+ WO 중 0건 — SFC 경로만 사용).
> `_TDAItem.ModelSeq`는 전 품목 0(기종으로 사용 불가). OSP 품목테이블 일부는 소문자 `companySeq`.

---

## 5. API 명세

### GET `/api/process-inventory/matrix?companySeq=1&factUnit=4&includeFossil=0|1`
```jsonc
{ "ok": true, "data": {
    "cells": [ { "model", "cellKijong", "kijongFromMaster", "wanNo", "wanDisplayNo",
                 "part", "ownPart", "itemName", "powerCell": {"pcNo","kijong"},
                 "proc": 256, "procName": "가공",
                 "pendingQty", "amount", "cumAmount", "unpricedQty",
                 "backedQty", "paperQty",                                     // [C1] 실증/기록만 (257/258만; 256은 null)
                 "backedAmount", "backedCumAmount",                           // [C1] 실증수량 기준 금액(주 표기)
                 "fossilQty",                                                 // 잔재 기여분(토글 ON시 >0)
                 "byVendor": [{"workCenterName","custSeq","qty","amount"}],   // 가공만
                 "byPlan":   [{ /* 드릴다운과 동일 grain + isFossil/fossilReason */ }] } ],
    "summary":  [ {"proc","procName","pendingQty","amount","cumAmount","unpricedQty"} ],
    "completed":[ {"wanNo","completedQty","stockAmount","stockUnitPrice", ...} ],
    "allWan":   [ /* 전 품번 유니버스(활동 0 포함) — 토글 OFF 시 행 생성용 */ ],
    "fossilReport": { "included", "agedCutoff": "20131231", "downstreamEraCutoff": "20241231",
                      "byProc": [{"proc","procName","lots","qty","amount"}],  // 토글 무관 항상 노출
                      "byReason": {"cancelled":{"lots","qty"},"aged":{"lots","qty"},
                                   "downstream":{"lots","qty"}} },            // [RC8b] 258 컬럼 기여분만
    "warehouseActual": {                                                      // [2026-07-03] 창고실물 대조
      "257": { "physicalQty", "matchQty", "matchPct", "screenQty", "screenPct",
               "disusedPhysicalQty", "disusedMatchQty",                       // [C1] 불용창고 실물·실증 기여분
               "byWh": [{"whSeq","whName","qty"}] },                          //   match=Σ품목 min(화면,실물) == Σbacked
      "258": { /* 연삭: 신진 219 + 지큐 2497 + 2300 */ } },                   // 화면 기대는 요청의 includeFossil 게이트와 동일 lot set
    "rowCounts": {"default","full"}, "negativeReport": { ... }, "amountCoverage": { ... },
    "meta": {"cachedAt","fresh","ageMs"} } }
```
- `includeFossil`(기본 0): 1이면 기록잔재 lot 포함 집계(§3.1b). cells/summary/byPlan 이 함께 바뀐다.

### GET `/api/process-inventory/trace?companySeq=1&factUnit=4&model=&wanNo=&proc=&includeFossil=0|1`
- proc=256/257/258: 생산계획번호별 행 `{prodPlanNo, itemNo(공정품번), itemName,
  prevItemNo, prevItemName, prevItemStock, wanNo, vendorName, prevIn, thisIn, pendingQty,
  backedQty, paperQty(C1 — 257/258만), lastTouch,
  unitPrice, amount, cumUnitPrice, cumAmount, workDate, isFossil, fossilReason('cancelled'|'aged'|'downstream')}`.
  라벨: prevLabel/thisLabel (예: 열처리 = 가공완료입고/열처리완료입고).
  `prevItemNo/prevItemStock`(열처리/연삭 행만, 가공 행 null): 이전 공정 산출품번과 그 품번의 외주창고
  (STAGE_WH — 열처리=214+2299 / 연삭=219+2497+2300, 불용 포함) 현재 실재고. 실재고 0 + 진행대기>0 → UI `실물0` 배지.
- proc=완성: 제품자재창고 품목 행.
- `includeFossil` 은 matrix 호출과 **동일 값**으로 넘겨야 셀==Σ드릴다운 불변식 성립 (UI가 자동 동기화).
- **불변식: Σ(rows.pendingQty) == 해당 셀 pendingQty** (금액도 동일) — 토글 양쪽 상태 모두.

### 캐시 (27f49bd)
| 계층 | TTL | 방식 |
|---|---|---|
| API 결과 | 25초 | key=`companySeq\|factUnit\|F{0\|1}` (includeFossil 포함), stale-while-revalidate, in-flight dedup |
| 라이브(플랜체인/완성재고) | 20초 | 매트릭스·트레이스가 동일 스냅샷 공유(정합 유지) |
| 마스터(단가/BOM/기종/워크센터) | 10분 | 변경 빈도 낮음 |
- 실측: 첫 로드 ~1.1s, 캐시 히트 ~35ms. 검증 시 `opts.noCache`로 우회 가능.

---

## 6. 검증 상태 (레드팀 감사 2026-07-02 · R1~R3 검증 2026-07-03)

8에이전트 6공격조(정합/독립재계산/배타성/완전성/금액/음수) 감사 → CRITICAL 6·MAJOR 10 발견
→ **전부 수정 반영**(d921641). 상세: `.tmp/redteam/INTEGRITY_REPORT.md`.
R1~R3은 3렌즈 화석 판정(`FOSSIL_VERDICT.md`) + 창고 실물 대사(`WAREHOUSE_RECON.md`) 후 적용.

| 검증 항목 | 결과 |
|---|---|
| 셀 == Σ드릴다운 (수량/단독/누적) | 기본 631셀 + 토글ON 972셀 — 양쪽 **0 mismatch** (셀 내부 + trace API 교차) |
| R1~R3 목표치 재현 | 열처리 1,450 / 연삭 5,965 — WAREHOUSE_RECON 변형(d) **정확 일치** |
| 토글 ON(잔재 포함) | 가공 5,652 / 열처리 3,612 / 연삭 15,879 = RECON 변형(b) 정확 일치, 3컬럼 총합 25,143 보존 |
| Δ(토글ON−기본) == fossilReport | 3공정 모두 MATCH (930 / 2,162 / 9,914) |
| Ground truth (현행 lot 보호) | 2026 lot(AT202605180024=32, AT202604140189=24, AT202601090030, AT202604010122) 기본 뷰 유지; AT202209290080 등 유령케이스 여전히 0; 리비전 분리 유지 (B032-1001F·B054-1001_F01은 잔재 물량만 보유 → 기본 뷰 셀 없음·allWan/토글ON 존재 = 의도) |
| 독립 SQL 재계산 대조 | 전 plan 벡터 비트 일치 (d921641) |
| 결정성 (동일 입력 2회) | 동일 |
| 유령대기 (연삭완료 로트의 상류 대기) | 10/10 케이스 제거 확인 |
| 리비전 분리 / 전 품번 표시 | 961/961 연삭품번 유니버스 포함 |
| 단위 테스트 | `node --test lib/breakerInventory.test.mjs` **77/77** (R1 4·R2/R3 12·C1/RC8b 15 추가) |
| 완성재고 | 1,708 불변 (R1~R3 무영향 — 창고 실재고 소스) |
| C1/RC8b (07-03 오후, 라이브) | 연삭 기본 3,958 (RC8b 분리 2,007/187 lots) · 실증 2,521 == matchQty(오분리 **0**, matched 전량 보존) · 열처리 실증 908 · 불용2300 실증 기여 141 · 셀==Σ드릴다운 (pending/backed/paper 각각) 기본 561셀+토글ON 980셀 **0 mismatch** + trace 교차(257/258 전수 361+728) 0 mismatch · noCache 2회 결정성 PASS · GT: AB062-0165A 열처리 실증0/기록만56·실물0 배지 유지 |

### 알려진 한계 / 운영 이슈 (숨기지 않고 노출 중)
1. **제2화석층(2022~24, 연삭 ~2,935개)**: last-touch 2022~24 lot 222건 — 이 중 ~1,044개는 실물이
   신진에 실재(노후재고), 나머지는 소비완료-258입고 미기록 추정. **실물 혼재율 ~36%라 R3 컷 확장으로
   자동 분리 불가** — 품목 단위 실사 후 운영 정리 대상 (WAREHOUSE_RECON §4-4/5).
2. **현행 기록시차**: 기본 열처리 1,450 중 미실증 ~575개 — 실물이 이미 열처리에 투입/통과했는데
   257입고 미기록(예: XP-AB-00002498 56개 전창고 재고 0, XP-AB-00002414 실물 53/장부 101),
   지시일이 미래인 계획 선행분 포함 — 운영 프로세스 이슈 (진행형).
3. **컷오프 경계 잔재**: R3(≤2013)을 수 주 차이로 비껴가는 화석 존재(예: XB054H1002D 잔여 50,
   최종터치 2014-01-10, 전창고 재고 0) — 하류기록/실물 zero-stock 교차검증형 보조 규칙 후보.
4. **미가격**: 단가 미등록 수량(기본 뷰 가공 1,625/열처리 126/연삭 445), 완성재고 26품목 — 단가 등록 필요.
5. **258단독 미결지시 546건**(수량 미가산, 행만 표시) — 업무 결정 대기. (266 번들 귀속은 R1로 결정 완료.)
6. **WH119(외주생산창고 공용)-재공에 열처리완료품 156개+** — 연삭대기 실물 일부가 신진 외 공용창고
   소재. 창고 대사 시 스코프 주의 (WAREHOUSE_RECON Caveats).

---

## 7. 실행 / 운영

```bash
cd g:/KSYSTEM_AGENT/frontend
npx next dev -H 0.0.0.0 -p 3300        # LAN 접근: http://<서버IP>:3300/process-inventory
node --test lib/breakerInventory.test.mjs   # 단위 테스트 58개
node ../.tmp/stageb_verify.mjs              # 정합성 전수 검증 (직접 lib 호출)
```
- 방화벽 인바운드 TCP 3300 허용 필요 (규칙명 NextDev3300 등록됨).
- ⚠ **검증/부하 작업은 사용자 서비스 포트(3300)에 보내지 말 것** — lib 직접 호출 또는 별도 포트 사용
  (과거 검증 트래픽이 서버를 포화시켜 사용자 화면 타임아웃 발생).
- ⚠ `next build`는 이 저장소의 무관한 기존 페이지(`pages/Dashboard.js` 등) 깨짐으로 실패 —
  본 화면 라우트는 `next dev`에서 정상 (프로덕션 빌드 전 해당 페이지 정리 필요).

## 8. 파일 맵

| 파일 | 역할 |
|---|---|
| `lib/breakerInventory.mjs` | 엔진: SQL·계산·캐시·기종/파워셀/단가 리졸버 + R1/R2/R3 잔재 분류 (모든 규칙의 원본) |
| `lib/db.mjs` | mssql 풀 (env 자체 파싱 — bare node에서도 동작) |
| `lib/breakerInventory.test.mjs` | 단위 테스트 58 (단조보정/단가결정성/분류 계약/R1 크레딧/R2·R3 잔재) |
| `pages/api/process-inventory/matrix.ts` / `trace.ts` | API 래퍼 + 결과 캐시 |
| `pages/process-inventory/index.js` | 매트릭스 UI (pivot, 토글, 폴링 30s, sticky) |
| `pages/process-inventory/DrilldownPanel.js` | 생산계획 추적 패널 |
| `analysis/breaker-inventory-verified.md` | .206 검증 게이트 산출물 (품목/공정/단가 확정 근거) |

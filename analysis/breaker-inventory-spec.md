# 브레이커 외주 공정별 재고 모니터링 — 시스템 명세서

> 작성: 2026-07-02 · 대상 독자: 유지보수 개발자 / ERP 운영자 / 검증자
> 코드: `frontend/lib/breakerInventory.mjs`(엔진) · `frontend/pages/process-inventory/`(UI) · `frontend/pages/api/process-inventory/`(API)
> 검증 이력: 레드팀 감사 `.tmp/redteam/INTEGRITY_REPORT.md` · 데이터모델 검증 `frontend/analysis/breaker-inventory-verified.md`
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
[필터]      기종 / 부품 4종 체크 / 외주처 / 활동없는품번 숨기기 토글
[매트릭스]  행 = 기종 › 파워셀품번 › 연삭품번(리비전) › 부품   (헤더 sticky 고정)
            열 = 가공 | 열처리 | 연삭 | 완성재고
[드릴다운]  셀 클릭 → 생산계획번호별 추적 패널
```

| 요소 | 의도 |
|---|---|
| 기종 | 어떤 브레이커 모델의 부품인지 (출고 계획의 기준 축) |
| 파워셀품번 | 4부품을 하나로 묶는 상위 조립체 — "이 파워셀을 만들 수 있는가"를 한눈에 |
| 연삭품번 | 관리 단위(=완성 반제품 품번). 리비전별 분리 — 리비전마다 도면/호환성이 다름 |
| 가공 셀 | `워크센터명 : 수량` 다중 라인 — 가공은 복수 업체에 분산되므로 업체별 표시 |
| 열처리/연삭 셀 | 단일 수량 — 업체가 사실상 1개(미성/신진)라 업체 표기 생략 |
| 단독금액 | 수량 × **이 공정** 외주단가 ("내 단가" — 이 공정에 지불할 금액) |
| 누적금액 | 수량 × (**가공부터 이 공정까지** 단가 합) — 대기 물량에 이미 투입된 총 외주비 |
| 미가격 N | 단가 미등록 수량 — 0원으로 섞지 않고 명시 (금액 과소표시 방지) |
| 완성재고 | 연삭까지 완료되어 자사 제품자재창고에 있는 실물 재고 + **재고금액**(누적단가×수량) |

---

## 3. 데이터 정의 (핵심 공식)

### 3.1 진행대기수량 — 생산계획(PlanNo) 흐름 기준
로트(생산계획 체인, 연삭품번 리비전)별로 계산 후 셀로 합산한다.

```
지시256 = Σ 작업지시수량(가공 WO, 취소 제외)
g256   = Σ 생산입고(가공)     ── 취소 지시라도 '실물 입고'는 집계 (M1 보정)
g257   = Σ 생산입고(열처리)
g258   = Σ 생산입고(연삭)

[단조 보정 — 중간공정 입고 미기록으로 인한 유령대기 제거 (C1/C2 보정)]
g257' = max(g257, g258)        # 연삭입고가 있으면 열처리는 끝난 것
g256' = max(g256, g257')       # 열처리입고가 있으면 가공은 끝난 것

가공   진행대기 = max(0, 지시256 − g256')
열처리 진행대기 = max(0, g256' − g257')
연삭   진행대기 = max(0, g257' − g258)
```
- floor(max 0)는 **보정 이후** 적용. 원시 음수 규모는 `negativeReport`로 전량 노출(M7).
- 266(가공+열처리 번들 공정)은 **가공 컬럼에 합산** (귀속 변경은 업무 결정 대기 — 코드 주석 참조).
- **불변식(검증 게이트): 모든 셀 값 == Σ(그 셀 드릴다운 행의 진행대기)** — 수량·단독·누적 각각.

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
`ATT제품자재창고(WHSeq=3, _TDAWH, 자사)`의 표준 실재고(이월+입고−출고, 품목별 음수 floor)
∩ 연삭(258) 산출품목. 표준 창고재고조회(`_SLGWHStockListQuery→_SLGGetInOutStock`) 재현 공식.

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

### GET `/api/process-inventory/matrix?companySeq=1&factUnit=4`
```jsonc
{ "ok": true, "data": {
    "cells": [ { "model", "cellKijong", "kijongFromMaster", "wanNo", "wanDisplayNo",
                 "part", "ownPart", "itemName", "powerCell": {"pcNo","kijong"},
                 "proc": 256, "procName": "가공",
                 "pendingQty", "amount", "cumAmount", "unpricedQty",
                 "byVendor": [{"workCenterName","custSeq","qty","amount"}],   // 가공만
                 "byPlan":   [{ /* 드릴다운과 동일 grain — 정합 검증용 */ }] } ],
    "summary":  [ {"proc","procName","pendingQty","amount","cumAmount","unpricedQty"} ],
    "completed":[ {"wanNo","completedQty","stockAmount","stockUnitPrice", ...} ],
    "allWan":   [ /* 전 품번 유니버스(활동 0 포함) — 토글 OFF 시 행 생성용 */ ],
    "rowCounts": {"default","full"}, "negativeReport": { ... }, "amountCoverage": { ... },
    "meta": {"cachedAt","fresh","ageMs"} } }
```

### GET `/api/process-inventory/trace?companySeq=1&factUnit=4&model=&wanNo=&proc=`
- proc=256/257/258: 생산계획번호별 행 `{prodPlanNo, itemNo(공정품번), itemName, wanNo, vendorName,
  prevIn, thisIn, pendingQty, unitPrice, amount, cumUnitPrice, cumAmount, workDate}`.
  라벨: prevLabel/thisLabel (예: 열처리 = 가공완료입고/열처리완료입고).
- proc=완성: 제품자재창고 품목 행.
- **불변식: Σ(rows.pendingQty) == 해당 셀 pendingQty** (금액도 동일).

### 캐시 (27f49bd)
| 계층 | TTL | 방식 |
|---|---|---|
| API 결과 | 25초 | key=`companySeq\|factUnit`, stale-while-revalidate, in-flight dedup |
| 라이브(플랜체인/완성재고) | 20초 | 매트릭스·트레이스가 동일 스냅샷 공유(정합 유지) |
| 마스터(단가/BOM/기종/워크센터) | 10분 | 변경 빈도 낮음 |
- 실측: 첫 로드 ~1.1s, 캐시 히트 ~35ms. 검증 시 `opts.noCache`로 우회 가능.

---

## 6. 검증 상태 (레드팀 감사, 2026-07-02)

8에이전트 6공격조(정합/독립재계산/배타성/완전성/금액/음수) 감사 → CRITICAL 6·MAJOR 10 발견
→ **전부 수정 반영**(d921641). 상세: `.tmp/redteam/INTEGRITY_REPORT.md`.

| 검증 항목 | 결과 |
|---|---|
| 셀 == Σ드릴다운 (수량/단독/누적) | 972/972 셀 **0 mismatch** |
| 독립 SQL 재계산 대조 | 전 plan 벡터 비트 일치 |
| 결정성 (동일 입력 2회) | 동일 |
| 유령대기 (연삭완료 로트의 상류 대기) | 10/10 케이스 제거 확인 |
| 리비전 분리 / 전 품번 표시 | 961/961 연삭품번 유니버스 포함 |
| 단위 테스트 | `node --test lib/breakerInventory.test.mjs` 42/42 |

### 알려진 한계 / 운영 이슈 (숨기지 않고 노출 중)
1. **기록 잔재(fossil)**: 진행대기에 ERP 기록 미비 잔재 포함 — 열처리 10,276 중 **8,818(86%)**,
   연삭 3,323(36%), 가공 941(17%)이 2013년 이전/작업지시 기록 없음. 외주창고 실물재고와 교차하면
   **최근 연도 물량 ≈ 실물**(신진 ~2,43x ↔ 연삭 2025~26 2,439). → 기본 기간필터 정책은 업무 결정 대기.
2. **미가격**: 단가 미등록 수량 가공 2,468/열처리 8,721/연삭 3,033, 완성재고 26품목 — 단가 등록 필요.
3. **미성 열처리 입고 지연/미기록** 진행형(2024+ 132플랜) — 운영 프로세스 이슈.
4. **266 번들 귀속**(현재 가공), **258단독 미결지시 546건**(수량 미가산, 행만 표시) — 업무 결정 대기.

---

## 7. 실행 / 운영

```bash
cd g:/KSYSTEM_AGENT/frontend
npx next dev -H 0.0.0.0 -p 3300        # LAN 접근: http://<서버IP>:3300/process-inventory
node --test lib/breakerInventory.test.mjs   # 단위 테스트 42개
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
| `lib/breakerInventory.mjs` | 엔진: SQL·계산·캐시·기종/파워셀/단가 리졸버 (모든 규칙의 원본) |
| `lib/db.mjs` | mssql 풀 (env 자체 파싱 — bare node에서도 동작) |
| `lib/breakerInventory.test.mjs` | 단위 테스트 42 (단조보정/단가결정성/분류 계약) |
| `pages/api/process-inventory/matrix.ts` / `trace.ts` | API 래퍼 + 결과 캐시 |
| `pages/process-inventory/index.js` | 매트릭스 UI (pivot, 토글, 폴링 30s, sticky) |
| `pages/process-inventory/DrilldownPanel.js` | 생산계획 추적 패널 |
| `analysis/breaker-inventory-verified.md` | .206 검증 게이트 산출물 (품목/공정/단가 확정 근거) |

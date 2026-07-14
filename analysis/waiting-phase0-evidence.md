# Phase 0 실측 증적 — 공정별 작업대기 (2026-07-13)

스크립트: `POPNEW/pop-monitoring-backend/scripts/verify-waiting-factunits.js`
실행: `cd POPNEW/pop-monitoring-backend && node scripts/verify-waiting-factunits.js`
DB: `.env`(MSSQL_HOST/PORT/DB/USER/PASSWORD) — 읽기 전용(EXEC 조회 SP + SELECT만). 종료 코드 0, ERROR 라인 없음.

| FactUnit | locations | plans (표본 위치) | procRows (표본 플랜) | lastActivity(distinct plans) | 판정 |
|---|---|---|---|---|---|
| 2 (CP) | 15행 | 115행 (loc=41) | 1행 (plan=579133, 상태분포 완료:1) | 150 | PASS |
| 3 (FE) | 30행 | 46행 (loc=2) | 2행 (plan=570558, 상태분포 미진행:2) | 206 | PASS |
| 4 (AT) | 9행 | 447행 (loc=36) | 3행 (plan=578604, 상태분포 미진행:2/부분진행:1) | 456 | PASS(기준) |

**게이트 판정: PASS — 3개 FactUnit 모두 에러/구조 불일치 없음.** SP 3종(`EVDM_SPDCodeHelpPOPWorkLocation` / `evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery` / `evdm_SPDPOPDailyWorkProcQuery_AT`)이 FactUnit=2/3/4 전부에서 동일 표준 8파라미터 XML 계약으로 동작했다. `procRows`의 컬럼 목록(FactUnit,ProdPlanSeq,ProdPlanNo,ModelSeq,ModelName,SerialNo,PoPProcSeq,ProcTypeProcNo,ProcTypeSeq,ProcTypeName,ProcSeq,ProcLocSeq,ProcName,WorkSeq,WorkStatus,WorkStatusName,ProcErrorYN,WorkingSTDate,WorkingENDDate,StartDate,TotalWorkingHour,PlannedQty,ActualQty,CompletedQty)도 FU2/FU3/FU4 전부 동일 — 구조 불일치 없음. 어떤 사업부도 계획 범위에서 제외되지 않는다.

## 부문 매핑 확정 (위치명 전수 기반)

실측된 54개 위치명(FU2 15 + FU3 30 + FU4 9)을 육안 전수 검사한 결과, 부문을 식별할 수 있는 유일한 안정적 substring은 `제관`(FAB)과 `조립`(ASM) 두 가지뿐이었다. 나머지(도장/검사/시험/탑재/전기/비가동 등)는 어느 쪽도 아니므로 unknown으로 분류한다.

- **FAB_NAME_PATTERNS = ['제관']**
  근거 위치명(전부 FU3=FE에서만 관측, FU2/FU4에는 `제관` 포함 위치 0건):
  - `FE_사다리 사다리제관` (ProcLocSeq=28)
  - `FE_굴절붐 굴절붐 제관` (ProcLocSeq=30)

- **ASM_NAME_PATTERNS = ['조립']**
  근거 위치명(FU2 5건 / FU3 11건 / FU4 2건, 총 18건):
  - FU2: `CP_BP_드라이브유닛조립`(41), `CP_BP_코어펌프조립`(42), `CP_BP_레그조립`(43), `CP_BP_메인조립`(45), `CP_BP_붐조립`(55)
  - FU3: `FE_아웃트리거 조립 및 탑재`(2), `FE_서브프레임그룹 조립`(3), `FE_통합블럭 조립 및 탑재`(4), `FE_플랫폼 조립`(5), `FE_턴테이블 조립 및 탑재`(7), `FE_턴테이블 조립_도장 후`(8), `FE_샤시 사전 작업( 조립 입고 후 작업)`(9), `FE_바스켓 조립 및 탑재`(12), `FE_사다리 사다리조립`(13), `FE_기능품 그룹 조립 및 탑재`(29), `FE_굴절붐 굴절붐 조립`(31)
  - FU4: `AT_BREAKER_파워셀조립`(36), `AT_BREAKER_BRACKET_조립`(37)

- **unknown 잔여 위치** (제관·조립 어느 substring도 없음 — 34건, 위치 전체의 과반):
  - FU2 (10건): `CP_BP_샤시개조`(44), `CP_BP_샤시탑재`(46), `CP_BP_붐탑재`(47), `CP_BP_시험`(48), `CP_BP_도장`(49), `CP_BP_액세서리`(50), `CP_BP_완성검사`(51), `CP_BP_확인검사`(52), `CP_비가동`(53), `CP_BP_비가동`(54)
  - FU3 (17건): `FE_하부 프레임 전기`(6), `FE_샤시 마운팅`(10), `FE_상부탑재/전기작업`(11), `FE_도장 전 바디`(14), `FE_도장 후 바디`(15), `FE_도장 후 전기`(16), `FE_자체 테스트`(17), `FE_1차 전장 세팅`(18), `FE_데칼/반사지`(19), `FE_전기 안전검사 이후`(20), `FE_외부 작업`(21), `FE_ED 완성 검사`(22), `FE_ED 출고 전 기능점검`(23), `FE_수요부 납품 검수`(24), `FE_비가동_검판_그외기타작업모음`(25), `FE_안전검사`(26), `FE_KFI 2차 중간검사`(27)
  - FU4 (7건): `AT_BREAKER_사상장`(38), `AT_BREAKER_세척장`(39), `AT_비가동`(40), `AT_기타`(56), `AT_CRUSHER_메인 프레임`(64), `AT_CRUSHER_마운팅 프레임`(65), `AT_CRUSHER_죠`(66)

  **참고(Task 2 설계자용 관찰)**: unknown 비중이 위치 총수의 과반(34/54 ≈ 63%)이다. `제관`/`조립` 2패턴만으로는 부문을 이분할 수 없다 — 도장/검사/시험/전기/비가동 등 공정 성격의 위치는 FAB도 ASM도 아니다. Task 2에서 FAB_NAME_PATTERNS/ASM_NAME_PATTERNS를 적용할 때 "매칭 안 되면 unknown/기타" 버킷을 반드시 별도로 두어야 한다(강제 이분류 금지). FactUnit=2(CP)는 `제관` 위치가 0건이라, FAB 축이 없는 사업부로 취급해야 한다.

---

## 스크립트 원문 출력

```
===== FactUnit=2 =====
[locations] 15 rows
  ProcLocSeq=41 ProcLocName="CP_BP_드라이브유닛조립"
  ProcLocSeq=42 ProcLocName="CP_BP_코어펌프조립"
  ProcLocSeq=43 ProcLocName="CP_BP_레그조립"
  ProcLocSeq=44 ProcLocName="CP_BP_샤시개조"
  ProcLocSeq=45 ProcLocName="CP_BP_메인조립"
  ProcLocSeq=46 ProcLocName="CP_BP_샤시탑재"
  ProcLocSeq=47 ProcLocName="CP_BP_붐탑재"
  ProcLocSeq=48 ProcLocName="CP_BP_시험"
  ProcLocSeq=49 ProcLocName="CP_BP_도장"
  ProcLocSeq=50 ProcLocName="CP_BP_액세서리"
  ProcLocSeq=51 ProcLocName="CP_BP_완성검사"
  ProcLocSeq=52 ProcLocName="CP_BP_확인검사"
  ProcLocSeq=53 ProcLocName="CP_비가동"
  ProcLocSeq=54 ProcLocName="CP_BP_비가동"
  ProcLocSeq=55 ProcLocName="CP_BP_붐조립"
[plans(loc=41)] 115 rows; sample= [ 'CP202607060001/완료', 'CP202607010193/완료', 'CP202607010192/완료' ]
[procRows(plan=579133)] 1 rows; status dist= { '완료': 1 }
  columns= FactUnit,ProdPlanSeq,ProdPlanNo,ModelSeq,ModelName,SerialNo,PoPProcSeq,ProcTypeProcNo,ProcTypeSeq,ProcTypeName,ProcSeq,ProcLocSeq,ProcName,WorkSeq,WorkStatus,WorkStatusName,ProcErrorYN,WorkingSTDate,WorkingENDDate,StartDate,TotalWorkingHour,PlannedQty,ActualQty,CompletedQty
[lastActivity] distinct plans=150

===== FactUnit=3 =====
[locations] 30 rows
  ProcLocSeq=2 ProcLocName="FE_아웃트리거 조립 및 탑재"
  ProcLocSeq=3 ProcLocName="FE_서브프레임그룹 조립"
  ProcLocSeq=4 ProcLocName="FE_통합블럭 조립 및 탑재"
  ProcLocSeq=5 ProcLocName="FE_플랫폼 조립"
  ProcLocSeq=6 ProcLocName="FE_하부 프레임 전기"
  ProcLocSeq=7 ProcLocName="FE_턴테이블 조립 및 탑재"
  ProcLocSeq=8 ProcLocName="FE_턴테이블 조립_도장 후"
  ProcLocSeq=9 ProcLocName="FE_샤시 사전 작업( 조립 입고 후 작업)"
  ProcLocSeq=10 ProcLocName="FE_샤시 마운팅"
  ProcLocSeq=11 ProcLocName="FE_상부탑재/전기작업"
  ProcLocSeq=12 ProcLocName="FE_바스켓 조립 및 탑재"
  ProcLocSeq=13 ProcLocName="FE_사다리 사다리조립"
  ProcLocSeq=14 ProcLocName="FE_도장 전 바디"
  ProcLocSeq=15 ProcLocName="FE_도장 후 바디"
  ProcLocSeq=16 ProcLocName="FE_도장 후 전기"
  ProcLocSeq=17 ProcLocName="FE_자체 테스트"
  ProcLocSeq=18 ProcLocName="FE_1차 전장 세팅"
  ProcLocSeq=19 ProcLocName="FE_데칼/반사지"
  ProcLocSeq=20 ProcLocName="FE_전기 안전검사 이후"
  ProcLocSeq=21 ProcLocName="FE_외부 작업"
  ProcLocSeq=22 ProcLocName="FE_ED 완성 검사"
  ProcLocSeq=23 ProcLocName="FE_ED 출고 전 기능점검"
  ProcLocSeq=24 ProcLocName="FE_수요부 납품 검수"
  ProcLocSeq=25 ProcLocName="FE_비가동_검판_그외기타작업모음"
  ProcLocSeq=26 ProcLocName="FE_안전검사"
  ProcLocSeq=27 ProcLocName="FE_KFI 2차 중간검사"
  ProcLocSeq=28 ProcLocName="FE_사다리 사다리제관"
  ProcLocSeq=29 ProcLocName="FE_기능품 그룹 조립 및 탑재"
  ProcLocSeq=30 ProcLocName="FE_굴절붐 굴절붐 제관"
  ProcLocSeq=31 ProcLocName="FE_굴절붐 굴절붐 조립"
[plans(loc=2)] 46 rows; sample= [ 'FE202601010053/미진행', 'FE202601010051/미진행', 'FE202601010042/공정이상' ]
[procRows(plan=570558)] 2 rows; status dist= { '미진행': 2 }
  columns= FactUnit,ProdPlanSeq,ProdPlanNo,ModelSeq,ModelName,SerialNo,PoPProcSeq,ProcTypeProcNo,ProcTypeSeq,ProcTypeName,ProcSeq,ProcLocSeq,ProcName,WorkSeq,WorkStatus,WorkStatusName,ProcErrorYN,WorkingSTDate,WorkingENDDate,StartDate,TotalWorkingHour,PlannedQty,ActualQty,CompletedQty
[lastActivity] distinct plans=206

===== FactUnit=4 =====
[locations] 9 rows
  ProcLocSeq=36 ProcLocName="AT_BREAKER_파워셀조립"
  ProcLocSeq=37 ProcLocName="AT_BREAKER_BRACKET_조립"
  ProcLocSeq=38 ProcLocName="AT_BREAKER_사상장"
  ProcLocSeq=39 ProcLocName="AT_BREAKER_세척장"
  ProcLocSeq=40 ProcLocName="AT_비가동"
  ProcLocSeq=56 ProcLocName="AT_기타"
  ProcLocSeq=64 ProcLocName="AT_CRUSHER_메인 프레임"
  ProcLocSeq=65 ProcLocName="AT_CRUSHER_마운팅 프레임"
  ProcLocSeq=66 ProcLocName="AT_CRUSHER_죠"
[plans(loc=36)] 447 rows; sample= [ 'AT202607060006/부분진행', 'AT202607060005/부분진행', 'AT202607060004/부분진행' ]
[procRows(plan=578604)] 3 rows; status dist= { '미진행': 2, '부분진행': 1 }
  columns= FactUnit,ProdPlanSeq,ProdPlanNo,ModelSeq,ModelName,SerialNo,PoPProcSeq,ProcTypeProcNo,ProcTypeSeq,ProcTypeName,ProcSeq,ProcLocSeq,ProcName,WorkSeq,WorkStatus,WorkStatusName,ProcErrorYN,WorkingSTDate,WorkingENDDate,StartDate,TotalWorkingHour,PlannedQty,ActualQty,CompletedQty
[lastActivity] distinct plans=456
```

---

## 운영 요구사항 (Task 4 실측, 2026-07-14)

**`MSSQL_POOL_MAX=30` 필수** (백엔드 `.env`, 기존 기본 10에서 상향).

- 근거: `AtMonitoringService.buildProcStatus()`가 사업부의 전 위치에 대해 `Promise.all`로 플랜 SP를 동시 호출하는데, FE(FactUnit=3)는 위치 30개라 풀 10 기본값에서는 20개 요청이 연결 대기열에 걸려 tarn 풀 획득 타임아웃(기본 `acquireTimeoutMillis` 30000ms) 발생 — int 스모크 2/2 재현 실패.
- 실측 검증: `MSSQL_POOL_MAX=30` 반영 후 `npm run test:int -- monitor-waiting` → **FactUnit 2/3/4 전원 PASS (3/3)**. 코드 무변경(풀 증설만)으로 해소 확인.
- **라이브 :3003 반영은 백엔드 재기동 시점에 적용된다** (`.env`는 프로세스 기동 시 로드).

FactUnit별 스모크 규모 (findWaiting 응답, 2026-07-14 실측):

| FactUnit | locations | cards |
|---|---|---|
| 2 (CP) | 15 | 890 |
| 3 (FE) | 30 | 3,230 |
| 4 (AT) | 9 | 660 |

# HED 생산현황 종합 모니터링 — API 명세서

> 작성일: 2026-06-11
> 대상 화면: HED Monitoring System — **(A)** 종합 모니터링 메인 대시보드, **(B)** 공정별 생산현황 모니터링
> 백엔드: Next.js API Routes (`frontend/pages/api/**`) + MSSQL(`mssql` 풀)
> DB: EVDM (K-System POP 영역)

---

## 0. 작성 원칙 (verify-then-execute)

이 명세의 모든 쿼리는 **실제 DB를 쿼리해 검증된 스키마**
(`frontend/analysis/pop-tables-db-analysis.md`, 2026-01-24 생성)의 `EVDM_TPDPOP*` 계열
테이블·컬럼만 사용한다.

- `PDDashBoard/production_monitoring_report.md` Part 3의 테이블(`_TPDWorkOrder`,
  `_TPDMachineOEE`, `_TSOOrder` 등)은 문서에 **"추정"**으로 명시된 일반 ERP 명칭이며
  EVDM 실 DB에 존재하지 않을 가능성이 높다. **이 명세에서는 사용하지 않는다.**
- 컬럼의 **존재**는 검증됨. 그러나 **데이터 의미(코드값, 시간 문자열 포맷, 적재율)**는
  미검증 항목이 있다. 해당 항목은 각 엔드포인트의 `⚠️ 미검증 가정`에 명시했고,
  §8에 전체 목록을 모았다. **운영 배포 전 §8 항목을 실 DB로 검증해야 한다.**

---

## 0.1 실 DB 검증 결과 (2026-06-11) — 쿼리 정정 반영

`172.18.100.206:14233/evdm`에 읽기전용 2회 점검(`scripts/_verify_dash*.js`, 실행 후 삭제) 결과.
아래 본문 쿼리는 **이 검증을 반영해 정정**되어 있다.

| 항목 | 검증 결과 | 명세 반영 |
|------|-----------|-----------|
| **`ShipDate`** | 29,385행 **전부 NULL(0% 적재)** — 미사용 컬럼 | 출고/추이를 ShipDate로 못 짬 → **`ProcTypeChkInfo.CompleteYN='1'`(완성)** 기준으로 변경 |
| 날짜 포맷 | `'YYYYMMDD'` 확정 (`EndDate="20260611"`) | `CASE WHEN ISDATE()=1 THEN CONVERT(date,…,112) END`(compat 100) |
| 시간 포맷 | **`'HH:MM'` 문자열**(우측 공백 패딩), `'HHMMSS'` 아님 (`ToTWorkTime="02:05"`, `TotalWorkingHour="00:47   "`, `StopTime="17:53   "`) | 공수/효율성/손실시간 = `HH:MM→분` 파싱으로 정정 |
| 완성(출고) 지표 | `EVDM_TPDPOPProcTypeChkInfo`(`ProdPlanSeq,ProcTypeSeq,CompleteYN,CompleteDate`). `CompleteYN='1'` 2026=**101대** / 2025=54대 | "출고대수"=완성단위로 정의 |
| 목표 대수 | 생산목표 테이블 **없음**(%Target%는 AC/HR/LG용). 계획단위(EndDate연도): 2026=357 / 2025=707 | "목표"=계획대수 근사 유지(외부 목표값 별도면 교체) |
| `StdWorkMan`,`STWorkDay` | **전부 NULL** | 효율성 표준값 = `StdWorkTime`+`TimeUnit`(=6050003) 사용 |
| 모델 마스터 | `_TDAModel(ModelSeq→ModelName,ModelNo)`. `DailyProdPlan.ModelSeq` 적재 확인 | §5 기종명 = `_TDAModel` 조인 |
| **사업부 키** | `ProcType/Location` 명이 `FE_`/`CP_` 접두. `BizUnit 1=CP, 2=FE`. `FactUnit 2=CP, 3=FE`(DailyWork ProcType명 기준), 4=기타 | 화면 B 스코프 = **BizUnit(+FactUnit)** |
| **공정 위치(ProcLoc)** | `EVDM_TPDPOPLocation`(BizUnit별) 명이 화면 B 공정열과 **정확히 일치**(FE_도장 전 바디 등). `DailyProdPlan.ProcLocSeq` 65% 적재, **단 1유닛=다수 ProcLoc행(전체 라우팅)** | 화면 B 열=ProcLoc. "현재위치"는 작업진행으로 도출(§8-J) |
| 코드값 | `EndYN`∈{null,'0','1'}; `WorkStatus`∈{2000278001~005}; `StopType`∈{2000293001~003}; `TimeUnit`=6050003 | 쿼리는 raw 코드 사용. **코드→한글명 디코딩 테이블 미발견**(표준 codehelp 아님) → §8-E/G 잔존 |
| 공정이상 규모 | 전체 52건(2025=42/2026=10), `ClosedDate` 대부분 NULL(미종결) | 손실시간은 종결분만 or 기준시각 보정(§6) |
| **SQL 호환성** | 서버=SQL Server 2019이나 **`EVDM` DB 호환성 수준=100(SQL 2008)** → `TRY_CONVERT`/`IIF`/`CONCAT`/`STRING_AGG` 등 2012+ 함수 **사용 불가**. `CONVERT(date,x,112)`·`ISDATE`·`SUM()OVER()`는 동작 | **모든 쿼리에서 `TRY_CONVERT` 제거** → `CASE WHEN ISDATE()=1 THEN CONVERT()` / `LIKE` 가드+`CAST`로 교체(반영 완료) |
| 실측 KPI(2026) | 누적공수≈**5522 M/D**, 완성≈**101대**, 효율성≈**0.6%**, 평균리드타임≈**545일** | 효율성·리드타임 값이 비정상 → 정의 재검토(§8-C, §5 비고) |

> ⚠️ 화면 스크린샷 수치(270/145/187/8630 등)는 **목업**이며 실측과 무관.
> ⚠️ **DB 호환성 100 제약**: 신규 쿼리 작성 시 2012+ 함수 금지(위 표). 본문 쿼리는 이미 호환 형태로 작성됨.

---

## 1. 화면 · 위젯 → 엔드포인트 매핑

본 명세는 2개 화면을 다룬다.

### 화면 A — 종합 모니터링 (위젯 9개 → 엔드포인트 4개)

| # | 위젯 | 엔드포인트 | 비고 |
|---|------|-----------|------|
| 1 | 년간 목표 대수 | `GET /api/dashboard/kpi-summary` | KPI 카드 6종 1회 호출 |
| 2 | 년간 출고대수(달성률) | `GET /api/dashboard/kpi-summary` | |
| 3 | 평균 제조 리드타임 | `GET /api/dashboard/kpi-summary` | |
| 4 | 프로세스 효율성 | `GET /api/dashboard/kpi-summary` | ⚠️ 공식 확정 필요 |
| 5 | 공정이상 발생건수 | `GET /api/dashboard/kpi-summary` | |
| 6 | 누적 투입 공수(M/D) | `GET /api/dashboard/kpi-summary` | |
| 7 | 전년 대비 월별 출고추이 | `GET /api/dashboard/shipment-trend` | 라인/영역 차트 |
| 8 | 기종별 리드타임 WORST 5 | `GET /api/dashboard/leadtime-worst` | 테이블 |
| 9 | 공정별 이상발생 유형 WORST TOP5 | `GET /api/dashboard/proc-error-types` | 테이블 |

→ 엔드포인트 명세: §3 ~ §6

### 화면 B — 공정별 생산현황 모니터링 (공정×지표 매트릭스 → 엔드포인트 1개)

화면 예: "공정별 생산현황 모니터링 - FE사업부 조립부문" — 가로축=공정(상부도장…검사),
세로축=지표 5종.

| 지표(행) | 의미 | 엔드포인트 |
|----------|------|-----------|
| 작업 호기 | 해당 공정에서 현재 작업 중인 호기(생산단위) 수 | `GET /api/monitor/process-status` |
| 투입인원 | 해당 공정 투입 작업자 수 | `GET /api/monitor/process-status` |
| 작업대기 | 해당 공정 착수 대기 호기 수 | `GET /api/monitor/process-status` |
| 재공품 | 해당 공정 재공(WIP) 호기 수 | `GET /api/monitor/process-status` |
| 공품이상 | 해당 공정 공정이상(미처리) 호기 수 | `GET /api/monitor/process-status` |

→ 엔드포인트 명세: §7. 좌측 메뉴 `현황조회`의 *공정별 작업대기 현황 / 공정 재공품 현황 /
공정별 공정이상품 현황*은 이 매트릭스 각 행의 드릴다운(호기별 목록)으로 본다(§7 비고).

---

## 2. 공통 사항

### 2.1 DB 연결

기존 라우트(`pages/api/live-grid-improved.ts`, `pages/api/process-completion/index.ts`)와
동일한 `mssql` 풀 캐시 패턴을 재사용한다. 환경변수(`.env.local`):

```
DB_USER=   DB_PW=   DB_HOST=   DB_PORT=   DB_NAME=
```

> 권고: 동일한 `getPool()` 구현이 라우트마다 중복되어 있다. 신규 대시보드 라우트는
> 공통 모듈 `frontend/lib/db.ts`로 추출해 재사용한다(§9 참고).

### 2.2 공통 파라미터

| 파라미터 | 타입 | 기본값 | 설명 |
|----------|------|--------|------|
| `companySeq` | int | `1` | 회사 시퀀스 |
| `factUnit` | int | `2` | 공장(사업부) 단위. **CP=2, FE=3, 기타=4**(검증). `0`=전체. ⚠️ §2.4 / §8-H |
| `year` | int | 당해연도 | 기준 연도(YYYY) |
| `bizUnit` | int | (옵션) | 사업장 단위 |

- 모든 쿼리는 **파라미터 바인딩**(`request.input(...)`)을 사용한다. 문자열 보간 금지.
- 읽기 전용(SELECT)만. INSERT/UPDATE/DELETE 금지.

### 2.3 응답 규약

```jsonc
// 성공
{ "ok": true, "data": <payload> }
// 실패
{ "ok": false, "error": "message", "code": "DB_ERROR" }
```

HTTP: 200(성공) / 400(파라미터 오류) / 405(메서드) / 500·503(DB).

### 2.4 날짜·공장 필터 주의 (검증된 제약)

- **날짜 컬럼은 문자열**이다: `EVDM_TPDPOPDailyProdPlan.ShipDate/SrtDate/EndDate`는 `nchar(8)`,
  `EVDM_TPDPOPDailyWork.WorkingSTDate/WorkingENDDate`는 `nvarchar(8)`. 포맷은 `'YYYYMMDD'`로
  가정한다. 공백/비정상 값이 섞일 수 있고 **DB 호환성 100이라 `TRY_CONVERT` 불가** →
  `CASE WHEN ISDATE(NULLIF(col,''))=1 THEN CONVERT(date, col, 112) END`로 방어한다(§0.1).
- **`EVDM_TPDPOPDailyProdPlan`에는 `FactUnit`/`BizUnit` 컬럼이 없다.** 따라서 계획·출고
  집계(위젯 1·2·7·8의 plan 부분)는 공장 단위로 직접 필터할 수 없다. 공장별로 끊으려면
  `EVDM_TPDPOPDailyWork`(FactUnit 보유)와 `ProdPlanSeq`로 조인해야 한다.

### 2.5 검증된 테이블 카탈로그 (이 명세에서 사용)

| 테이블 | 역할 | 핵심 컬럼 |
|--------|------|-----------|
| `EVDM_TPDPOPDailyProdPlan` | 생산계획(단위×공정) | `ProdPlanSeq`(생산단위=1대), `ModelSeq`, `SerialNo`, `TemplateSeq`, `ProcTypeSeq`, `ProcSeq`, **`ProcLocSeq`**(공정위치), `SrtDate/EndDate`, ~~`ShipDate`~~(검증: 0% 적재·미사용) |
| `EVDM_TPDPOPDailyWork` | 작업실적(공정별 실행) | `WorkSeq`, `FactUnit`, `ProdPlanSeq`, `ProcTypeSeq`, `ProcSeq`, `WorkingSTDate/ENDDate`, `ToTWorkTime`, `ToTWorkerCNT`, `WorkStatus`, `EndYN`, `StopType` |
| `EVDM_TPDPOPDailyWorker` | 작업자별 투입공수 | `WorkSeq`, `EmpSeq`, `WorkingDate`, **`TotalWorkingHour`**, `ActualQty`, `ProcErrorYN` |
| `EVDM_TPDPOPProcErrorInfo` | 공정이상(정지) 발생 | `ProcStopSeq`, `StopType`, `StopDate/StopTime`, `ClosedDate/ClosedTime` |
| `EVDM_TPDPOPProcErrorResult` | 공정이상 처리(부서배정) | `ProcStopSeq`, `ToDeptSeq`, `ReceivedDate`, `CompletionDueDate`, `ClosedDate` |
| `EVDM_TPDPOPProcType` | 공정유형 마스터 | `ProcTypeSeq`, `ProcTypeName` |
| `EVDM_TPDPOPProcTypeItem` | 공정유형 표준(표준공수/일수) | `ProcTypeSeq`, `ProcSeq`, `StdWorkTime`, `StdWorkMan`, `STWorkDay` |

> 모델명(`ModelSeq → ModelName`) 해석: 검증된 SP `evdm_TPDPOPDailyWorkProcTypeWorkEndQuery`
> 가 결과셋에 `ModelName`을 포함한다(`process-completion/index.ts`에서 사용 중). 모델 마스터
> 테이블 직접 조인 대신 이 SP 재사용 또는 마스터 테이블 검증이 필요하다(§8-A).

---

## 3. `GET /api/dashboard/kpi-summary` — KPI 카드 6종

### 요청
```
GET /api/dashboard/kpi-summary?companySeq=1&factUnit=2&year=2026
```

### 응답
```jsonc
{
  "ok": true,
  "data": {
    "targetUnits": 270,            // 년간 목표 대수
    "shippedUnits": 145,           // 년간 출고 대수
    "achieveRate": 53.7,           // 달성률(%) = shipped/target*100
    "avgLeadDays": 65.3,           // 평균 제조 리드타임(일)
    "processEfficiency": 32.3,     // 프로세스 효율성(%)  ⚠️
    "procErrorCount": 187,         // 공정이상 발생건수
    "cumulativeManDays": 8630      // 누적 투입 공수(M/D)
  }
}
```

### 쿼리 (MSSQL, 파라미터: `@CompanySeq`, `@FactUnit`, `@Year`)

**(1) 년간 목표 대수** — 해당 연도 계획된 생산단위 수
```sql
SELECT COUNT(DISTINCT ProdPlanSeq) AS targetUnits
FROM   EVDM_TPDPOPDailyProdPlan
WHERE  CompanySeq = @CompanySeq
  AND  LEFT(EndDate, 4) = @Year;     -- 계획 종료연도 기준
```
> ⚠️ "목표"가 별도 목표관리 테이블/설정값일 수 있음(§8-B). 위 쿼리는 "계획 대수"로 근사.

**(2) 년간 출고(완성) 대수** — `ProcTypeChkInfo.CompleteYN='1'` 완성 단위 *(검증: ShipDate 0% 적재로 폐기)*
```sql
SELECT COUNT(DISTINCT ProdPlanSeq) AS shippedUnits
FROM   EVDM_TPDPOPProcTypeChkInfo
WHERE  CompanySeq = @CompanySeq
  AND  CompleteYN = '1'
  AND  LEFT(CompleteDate, 4) = @Year;     -- 실측 2026=101대 / 2025=54대
```
> 달성률 = `shippedUnits / NULLIF(targetUnits,0) * 100` (앱에서 계산).
> ⚠️ 진정한 "출고(납품)"는 SL/LG 모듈일 수 있음 — POP 내부 최근접 지표=완성. 최종공정만 집계하려면
> 해당 사업부 마지막 `ProcTypeSeq` 조건 추가(§8-B).

**(3) 평균 제조 리드타임(일)** — 실적(DailyWork) 단위별 시작~종료
```sql
;WITH u AS (
    SELECT ProdPlanSeq,
           MIN(CASE WHEN ISDATE(NULLIF(WorkingSTDate, ''))  = 1 THEN CONVERT(date, WorkingSTDate,  112) END) AS stDate,
           MAX(CASE WHEN ISDATE(NULLIF(WorkingENDDate, '')) = 1 THEN CONVERT(date, WorkingENDDate, 112) END) AS enDate
    FROM   EVDM_TPDPOPDailyWork
    WHERE  CompanySeq = @CompanySeq
      AND  (@FactUnit = 0 OR FactUnit = @FactUnit)
      AND  EndYN = '1'                                   -- 검증: '1'=완료
    GROUP BY ProdPlanSeq
)
SELECT AVG(CAST(DATEDIFF(DAY, stDate, enDate) AS float)) AS avgLeadDays
FROM   u
WHERE  stDate IS NOT NULL AND enDate IS NOT NULL
  AND  enDate >= stDate
  AND  LEFT(CONVERT(char(8), enDate, 112), 4) = @Year;
```
> ⚠️ 실측값 ≈ **545일**로 과대 → 단위별 `MIN(시작)~MAX(종료)`가 재작업/구이력을 포함할 수 있음.
> 리드타임 정의(최초 착수~최종 완성, 비가동 제외 등) 정교화 필요. `EndYN='1'`=완료(검증).

**(4) 프로세스 효율성(%)** — 표준공수 / 실제공수 *(검증 반영: StdWorkMan NULL → StdWorkTime, ToTWorkTime=HH:MM)*
```sql
-- 표준공수 = StdWorkTime (StdWorkMan/STWorkDay 전부 NULL이라 사용 불가). 실제공수 = ToTWorkTime 'HH:MM' → 분
SELECT CAST(SUM(std.StdWorkTime) AS float)
       / NULLIF(SUM(
             CAST(LEFT(RTRIM(w.ToTWorkTime), 2) AS int) * 60
           + CAST(SUBSTRING(RTRIM(w.ToTWorkTime), 4, 2) AS int)
         ), 0) * 100 AS processEfficiency
FROM   EVDM_TPDPOPDailyWork w
JOIN   EVDM_TPDPOPProcTypeItem std
       ON  std.CompanySeq  = w.CompanySeq
       AND std.ProcTypeSeq = w.ProcTypeSeq
       AND std.ProcSeq     = w.ProcSeq
WHERE  w.CompanySeq = @CompanySeq
  AND  (@FactUnit = 0 OR w.FactUnit = @FactUnit)
  AND  w.EndYN = '1'                                   -- 검증: EndYN ∈ {null,'0','1'}, '1'=완료
  AND  RTRIM(w.ToTWorkTime) LIKE '[0-9][0-9]:[0-9][0-9]'   -- 'HH:MM'만 (compat 100: TRY_CONVERT 불가)
  AND  LEFT(w.WorkingENDDate, 4) = @Year;
```
> ⚠️ 잔존(§8-C): **실측값 ≈ 0.6%** — `StdWorkTime` 합이 실제(분) 대비 매우 작음 → `StdWorkTime`
> 단위(`TimeUnit=6050003`)·효율성 정의 미확정. 표준이 분이 아니거나 공식이 다름. 운영 합의 필요.
> 대안(완료율) = `완료공정수 / 전체공정수`.

**(5) 공정이상 발생건수**
```sql
SELECT COUNT(*) AS procErrorCount
FROM   EVDM_TPDPOPProcErrorInfo
WHERE  CompanySeq = @CompanySeq
  AND  LEFT(StopDate, 4) = @Year;
```

**(6) 누적 투입 공수(M/D)** — 작업자별 공수 합산 *(검증 반영: TotalWorkingHour='HH:MM')*
```sql
-- TotalWorkingHour 'HH:MM' → 분 → 시간 → M/D(1일=8h). compat 100 → TRY_CONVERT 불가, LIKE 가드+CAST
SELECT SUM(
           CAST(LEFT(RTRIM(TotalWorkingHour), 2) AS int) * 60
         + CAST(SUBSTRING(RTRIM(TotalWorkingHour), 4, 2) AS int)
       ) / 60.0 / 8.0 AS cumulativeManDays
FROM   EVDM_TPDPOPDailyWorker
WHERE  CompanySeq = @CompanySeq
  AND  LEFT(WorkingDate, 4) = @Year
  AND  RTRIM(TotalWorkingHour) LIKE '[0-9][0-9]:[0-9][0-9]';   -- 'HH:MM'만
```
> 검증: `TotalWorkingHour`=`'HH:MM'`(예 `"03:28"`). **실측 2026 ≈ 5522 M/D**. 공장(사업부) 필터가
> 필요하면 `WorkSeq`로 `DailyWork`(FactUnit) 조인. M/D 환산 1일=8h(현장 표준 다르면 조정).

---

## 4. `GET /api/dashboard/shipment-trend` — 전년 대비 월별 출고추이

### 요청
```
GET /api/dashboard/shipment-trend?companySeq=1&year=2026
```

### 응답
```jsonc
{
  "ok": true,
  "data": [
    { "month": 1,  "current": 230, "previous": 195 },
    { "month": 2,  "current": 245, "previous": 210 },
    // ... 12개월
  ]
}
```

### 쿼리 (파라미터: `@CompanySeq`, `@Year`, `@PrevYear = @Year - 1`) *(검증 반영: ShipDate→완성)*
```sql
SELECT LEFT(CompleteDate, 4)                      AS yr,
       CAST(SUBSTRING(CompleteDate, 5, 2) AS int) AS mon,
       COUNT(DISTINCT ProdPlanSeq)                AS shippedUnits
FROM   EVDM_TPDPOPProcTypeChkInfo
WHERE  CompanySeq = @CompanySeq
  AND  CompleteYN = '1'
  AND  NULLIF(CompleteDate, '') IS NOT NULL
  AND  LEFT(CompleteDate, 4) IN (@Year, @PrevYear)
GROUP BY LEFT(CompleteDate, 4), SUBSTRING(CompleteDate, 5, 2)
ORDER BY yr, mon;
```
> 검증: `ShipDate` 0% 적재 → 완성(`CompleteDate`) 기준으로 변경. 앱에서 `yr` 피벗 후
> `current`/`previous` 매핑 + 1~12월 누락분 0 채움.

---

## 5. `GET /api/dashboard/leadtime-worst` — 기종별 리드타임 WORST 5

표준 LT(계획 시작~종료) vs 실제 LT(실적 시작~종료)를 기종(ModelSeq)별 평균으로 비교,
실제 LT가 긴 순으로 정렬.

### 요청
```
GET /api/dashboard/leadtime-worst?companySeq=1&factUnit=2&year=2026&top=5
```

### 응답
```jsonc
{
  "ok": true,
  "data": [
    { "modelSeq": 1234, "modelName": "ERL53C",
      "stdLeadDays": 60.0, "actLeadDays": 92.0, "achieveRate": 65.2 }
    // ... top N
  ]
}
```

### 쿼리 (파라미터: `@CompanySeq`, `@FactUnit`, `@Year`, `@Top`)
```sql
;WITH pl AS (          -- 표준(계획) 리드타임: 단위별 계획 시작~종료 (※ plan은 예약어→pl)
    SELECT ProdPlanSeq, ModelSeq,
           MIN(CASE WHEN ISDATE(NULLIF(SrtDate, '')) = 1 THEN CONVERT(date, SrtDate, 112) END) AS pStart,
           MAX(CASE WHEN ISDATE(NULLIF(EndDate, '')) = 1 THEN CONVERT(date, EndDate, 112) END) AS pEnd
    FROM   EVDM_TPDPOPDailyProdPlan
    WHERE  CompanySeq = @CompanySeq
    GROUP BY ProdPlanSeq, ModelSeq
),
act AS (               -- 실제 리드타임: 단위별 실적 시작~종료
    SELECT ProdPlanSeq,
           MIN(CASE WHEN ISDATE(NULLIF(WorkingSTDate, ''))  = 1 THEN CONVERT(date, WorkingSTDate,  112) END) AS aStart,
           MAX(CASE WHEN ISDATE(NULLIF(WorkingENDDate, '')) = 1 THEN CONVERT(date, WorkingENDDate, 112) END) AS aEnd
    FROM   EVDM_TPDPOPDailyWork
    WHERE  CompanySeq = @CompanySeq
      AND  (@FactUnit = 0 OR FactUnit = @FactUnit)
      AND  EndYN = '1'                                   -- 검증: '1'=완료
    GROUP BY ProdPlanSeq
)
SELECT TOP (@Top)
       p.ModelSeq,
       AVG(CAST(DATEDIFF(DAY, p.pStart, p.pEnd) AS float)) AS stdLeadDays,
       AVG(CAST(DATEDIFF(DAY, a.aStart, a.aEnd) AS float)) AS actLeadDays,
       AVG(CAST(DATEDIFF(DAY, p.pStart, p.pEnd) AS float))
         / NULLIF(AVG(CAST(DATEDIFF(DAY, a.aStart, a.aEnd) AS float)), 0) * 100
         AS achieveRate
FROM   pl p
JOIN   act  a ON a.ProdPlanSeq = p.ProdPlanSeq
WHERE  p.pStart IS NOT NULL AND a.aEnd IS NOT NULL AND a.aEnd >= a.aStart
  AND  LEFT(CONVERT(char(8), a.aEnd, 112), 4) = @Year
GROUP BY p.ModelSeq
ORDER BY actLeadDays DESC;     -- WORST = 실제 LT 긴 순
```
> `modelName`(기종): `LEFT JOIN _TDAModel m ON m.CompanySeq=@CompanySeq AND m.ModelSeq=p.ModelSeq`
> → `m.ModelName`/`m.ModelNo` (검증: `_TDAModel`이 모델 마스터). 단 화면의 기종(ERL53C 등)이
> 모델명과 다르면 `TemplateName`/`ItemClassSeq`가 기종일 수 있음 — 확인(§8-A).
> 달성률 공식(`표준/실제*100`)은 확정 대상(스크린샷 표본값과 정확히 일치하지 않음).
> ⚠️ 실측 `actLeadDays` 과대(예 607일) — §3-3과 동일 원인(단위별 MIN/MAX가 재작업·구이력 포함).
> 리드타임 정의 정교화 후 확정. 쿼리 자체는 실 DB 실행 검증됨(9/9 PASS).

---

## 6. `GET /api/dashboard/proc-error-types` — 공정별 이상발생 유형 WORST TOP5

공정이상을 유형(`StopType`)별로 집계: 건수 / 손실시간 / 비율.

### 요청
```
GET /api/dashboard/proc-error-types?companySeq=1&year=2026&top=5
```

### 응답
```jsonc
{
  "ok": true,
  "data": [
    { "stopType": 10, "typeName": "결품", "cnt": 156, "lossHours": 1248, "ratio": 40.0 }
    // ... top N
  ]
}
```

### 쿼리 (파라미터: `@CompanySeq`, `@Year`, `@Top`)
```sql
-- 검증: StopDate/ClosedDate='YYYYMMDD', StopTime/ClosedTime='HH:MM'(우측 공백). compat 100 → ISDATE 가드
;WITH e AS (
    SELECT StopType,
           CASE WHEN ClosedDate IS NOT NULL AND ISDATE(StopDate) = 1 AND ISDATE(ClosedDate) = 1
                THEN DATEDIFF(MINUTE,
                       CONVERT(datetime, RTRIM(StopDate)   + ' ' + RTRIM(StopTime)),
                       CONVERT(datetime, RTRIM(ClosedDate) + ' ' + RTRIM(ClosedTime)))
           END AS lossMin                      -- 미종결(ClosedDate NULL)이면 NULL
    FROM   EVDM_TPDPOPProcErrorInfo
    WHERE  CompanySeq = @CompanySeq
      AND  LEFT(StopDate, 4) = @Year
)
SELECT TOP (@Top)
       StopType,
       COUNT(*)                                            AS cnt,
       SUM(CASE WHEN lossMin > 0 THEN lossMin ELSE 0 END) / 60.0 AS lossHours,
       COUNT(*) * 100.0 / NULLIF(SUM(COUNT(*)) OVER (), 0) AS ratio
FROM   e
GROUP BY StopType
ORDER BY cnt DESC;
```
> ⚠️ `typeName`(StopType 코드→명) **미해결**: 실측 코드는 `2000293001/002/003`(3종)이며 표준
> codehelp에 디코딩 테이블이 없음 → 코드명 매핑 테이블을 추가로 찾아야 함(§8-E). 화면의
> 결품/자재지연/설비고장/부적합/기타(5종)는 목업.
> ⚠️ `ClosedDate`가 대부분 NULL(미종결) → `lossHours`는 종결분만 집계됨. 진행중 손실까지 포함하려면
> `ClosedDate/ClosedTime` 자리에 `GETDATE()` 보정. 실측 규모 작음(연 10~42건).

---

## 7. `GET /api/monitor/process-status` — [화면 B] 공정별 생산현황 모니터링

"공정별 생산현황 모니터링 - {사업부 조립부문}"(예: FE사업부 조립부문) 화면. 한 **사업부(BizUnit)**의
공정 위치(ProcLoc)별 지표 5종을 매트릭스로 반환한다. 가로축=공정(위치), 세로축=지표.

*검증 반영: 화면 열 = `EVDM_TPDPOPLocation`(BizUnit별, 명칭이 화면과 일치). FE=BizUnit 2 / FactUnit 3.*

### 요청
```
GET /api/monitor/process-status?companySeq=1&bizUnit=2&factUnit=3&date=20260119
```

| 파라미터 | 타입 | 기본 | 설명 |
|----------|------|------|------|
| `bizUnit` | int | (필수) | 사업부. **FE=2, CP=1**(검증: Location/ProcType 명 접두). 화면 열 소스 |
| `factUnit` | int | (옵션) | DailyWork 실적 필터. **FE=3, CP=2**(검증). `0`/생략=BizUnit만으로 |
| `date` | nchar(8) | 당일 | 기준일(`YYYYMMDD`) |

### 응답
```jsonc
{
  "ok": true,
  "data": {
    "bizUnit": 2,
    "processes": [
      { "procLocSeq": 14, "procLocName": "FE_도장 전 바디",
        "activeUnits": 2, "workers": 3, "waitingUnits": 3, "wipUnits": 23, "errorUnits": 1 }
      // ... ProcLoc 순서대로
    ]
  }
}
```
> ⚠️ 열 소스 대안: 화면 라벨(상부도장/하부도장 등)이 `ProcLoc`명과 완전히 일치하진 않음 →
> 부문 표시용 템플릿/매핑일 수 있음. ProcType 기준이 맞으면 `Location`을 `ProcType`(+`ProcTypeItem.BizUnit`)로 교체(§8-J).

### 7.1 공정(열) 목록 — 사업부 공정 위치
```sql
SELECT ProcLocSeq, ProcLocName
FROM   EVDM_TPDPOPLocation
WHERE  CompanySeq = @CompanySeq AND BizUnit = @BizUnit   -- FE=2 (검증: FE_ 접두 명칭)
ORDER BY ProcLocSeq;
```

### 7.2 공정별 지표 — 단일 쿼리 (파라미터: `@CompanySeq`, `@BizUnit`, `@FactUnit`)
> 검증: `DailyWork`엔 `ProcLocSeq`가 없어 `DailyProdPlan(ProdPlanSeq,PoPProcSeq)→ProcLocSeq`로 위치 부여.
> `WorkStatus=2000278002`=작업중(데이터 패턴 기반 추정, §8-G), `EndYN='1'`=완료, `ClosedDate IS NULL`=미종결.
```sql
;WITH locs AS (                  -- 열(공정 위치) 목록
    SELECT ProcLocSeq, ProcLocName
    FROM   EVDM_TPDPOPLocation
    WHERE  CompanySeq = @CompanySeq AND BizUnit = @BizUnit
),
pl AS (                          -- 이 사업부 위치별 계획행 (위치=ProcLocSeq). ※ plan은 예약어→pl
    SELECT ProdPlanSeq, PoPProcSeq, ProcLocSeq
    FROM   EVDM_TPDPOPDailyProdPlan
    WHERE  CompanySeq = @CompanySeq
      AND  ProcLocSeq IN (SELECT ProcLocSeq FROM locs)
),
wk AS (                          -- 실적(작업) + 위치(plan 조인)
    SELECT p.ProcLocSeq, w.WorkSeq, w.ProdPlanSeq, w.WorkStatus, w.EndYN, w.WorkingSTDate
    FROM   EVDM_TPDPOPDailyWork w
    JOIN   pl p ON p.ProdPlanSeq = w.ProdPlanSeq AND p.PoPProcSeq = w.PoPProcSeq
    WHERE  w.CompanySeq = @CompanySeq AND (@FactUnit = 0 OR w.FactUnit = @FactUnit)
),
active AS (                      -- 작업 호기: 작업중(2000278002)
    SELECT ProcLocSeq, COUNT(DISTINCT ProdPlanSeq) AS cnt
    FROM   wk WHERE WorkStatus = 2000278002 AND ISNULL(EndYN,'') <> '1'
    GROUP BY ProcLocSeq
),
worker AS (                      -- 투입인원: 진행 작업 distinct 작업자
    SELECT w.ProcLocSeq, COUNT(DISTINCT wkr.EmpSeq) AS cnt
    FROM   wk w
    JOIN   EVDM_TPDPOPDailyWorker wkr
           ON wkr.CompanySeq = @CompanySeq AND wkr.WorkSeq = w.WorkSeq AND wkr.WorkStatus = 2000278002
    GROUP BY w.ProcLocSeq
),
waiting AS (                     -- 작업대기: 위치 계획 있으나 미착수
    SELECT p.ProcLocSeq, COUNT(DISTINCT p.ProdPlanSeq) AS cnt
    FROM   pl p
    WHERE  NOT EXISTS (
             SELECT 1 FROM EVDM_TPDPOPDailyWork w
             WHERE  w.CompanySeq = @CompanySeq AND w.ProdPlanSeq = p.ProdPlanSeq
               AND  w.PoPProcSeq = p.PoPProcSeq AND ISNULL(w.WorkingSTDate,'') <> '')
    GROUP BY p.ProcLocSeq
),
wip AS (                         -- 재공품: 착수~미완료(현재 위치 체류). ⚠️ §8-J
    SELECT ProcLocSeq, COUNT(DISTINCT ProdPlanSeq) AS cnt
    FROM   wk WHERE ISNULL(WorkingSTDate,'') <> '' AND ISNULL(EndYN,'') <> '1'
    GROUP BY ProcLocSeq
),
err AS (                         -- 공품이상: 미종결 공정이상(위치별)
    SELECT w.ProcLocSeq, COUNT(DISTINCT e.ProcStopSeq) AS cnt
    FROM   EVDM_TPDPOPProcErrorInfo e
    JOIN   wk w ON w.WorkSeq = e.WorkSeq
    WHERE  e.CompanySeq = @CompanySeq AND e.ClosedDate IS NULL
    GROUP BY w.ProcLocSeq
)
SELECT s.ProcLocSeq, s.ProcLocName,
       ISNULL(active.cnt,  0) AS activeUnits,
       ISNULL(worker.cnt,  0) AS workers,
       ISNULL(waiting.cnt, 0) AS waitingUnits,
       ISNULL(wip.cnt,     0) AS wipUnits,
       ISNULL(err.cnt,     0) AS errorUnits
FROM   locs s
LEFT JOIN active  ON active.ProcLocSeq  = s.ProcLocSeq
LEFT JOIN worker  ON worker.ProcLocSeq  = s.ProcLocSeq
LEFT JOIN waiting ON waiting.ProcLocSeq = s.ProcLocSeq
LEFT JOIN wip     ON wip.ProcLocSeq     = s.ProcLocSeq
LEFT JOIN err     ON err.ProcLocSeq     = s.ProcLocSeq
ORDER BY s.ProcLocSeq;
```

### 7.3 드릴다운 (좌측 메뉴 `현황조회`)
각 행 = 같은 매트릭스의 단일 지표 호기별 목록. 위 CTE의 `COUNT(DISTINCT ProdPlanSeq)`를
`ProdPlanSeq/ModelSeq/SerialNo` SELECT로 바꾸고 `ProcLocSeq` 필터를 추가한다.

| 메뉴 | 대응 CTE | 비고 |
|------|----------|------|
| 공정별 작업대기 현황 | `waiting` | 미착수 호기 목록 |
| 공정 재공품 현황 | `wip` | 재공 호기 목록 ⚠️ §8-J |
| 공정별 공정이상품 현황 | `err` | 미종결 이상 호기 목록 |

### ⚠️ 미검증 가정 (검증 후 잔존)
- ⚠️ `WorkStatus=2000278002`=작업중은 **데이터 패턴 기반 추정**(코드명 디코딩 테이블 미발견, §8-G).
  틀리면 `active`/`worker` 수치가 어긋남.
- ⚠️ **재공품(`wip`)="현재 위치"**: `DailyProdPlan.ProcLocSeq`는 1유닛=다수행(전체 라우팅)이라
  위치 카운트로 직접 못 씀 → `wk`(실적 착수~미완료)로 근사. 정확한 프론티어 공정 로직 확정 필요(§8-J).
  스크린샷 작업호기(2) ≪ 재공품(23) → 서로 다른 모집단.
- ⚠️ 사업부 키: **BizUnit(2=FE)와 FactUnit(3=FE)가 다른 번호** — 열은 BizUnit, 실적은 FactUnit(§8-H).
- ⚠️ 열 소스(ProcLoc vs ProcType vs 부문 표시 템플릿) 최종 확정 필요(§8-J).

---

## 8. 미검증 가정 — 검증 결과(2026-06-11) 반영

✅=해결(쿼리 정정 완료) · ◐=부분 해결(잔존 판단 필요) · ⬜=미해결(운영 합의/추가조사)

| # | 항목 | 상태 | 검증 결과 / 잔여 |
|---|------|:----:|------------------|
| A | `ModelSeq → ModelName` 마스터 | ✅ | `_TDAModel(ModelSeq→ModelName,ModelNo)` 확인. 단 화면 "기종"(ERL53C)이 모델명/ModelNo/Template명 중 무엇인지 라벨 합의 필요 |
| B | "목표 대수" 출처 | ◐ | 생산목표 테이블 **없음** → "계획 대수"(EndDate연도 distinct ProdPlanSeq)로 정의. 외부 목표값 있으면 교체 |
| C | 효율성 공식 + 표준/실제공수 단위 | ◐ | `StdWorkMan/STWorkDay` 전부 NULL → `StdWorkTime` 사용. 실제=`ToTWorkTime 'HH:MM'`. **잔여**: `StdWorkTime` 단위(`TimeUnit=6050003`=분/시) + 효율성 정의 합의 |
| D | `TotalWorkingHour` 단위 → M/D | ✅ | `'HH:MM'` 문자열 확정 → 분 환산 후 ÷60÷8. 쿼리 정정 완료 |
| E | `StopType` 코드 → 유형명 | ⬜ | 실측 코드 `2000293001~003`(3종). **표준 codehelp에 디코딩 테이블 없음** → 코드명 매핑 소스 추가 조사 필요 |
| F | 날짜/시간 포맷·적재율 | ✅ | 날짜=`'YYYYMMDD'`, 시간=`'HH:MM'`(우측 패딩). **`ShipDate` 0% 적재**→완성 기준 전환. 쿼리 전반 정정 완료 |
| G | `EndYN`/`WorkStatus`/`ProcErrorYN` 코드 | ◐ | `EndYN`: `'1'`=완료 확정. `WorkStatus 2000278002`=작업중은 **데이터 패턴 추정**(디코딩 테이블 미발견). 운영 확인 필요 |
| H | 사업부/공장 코드값 | ✅ | `BizUnit 1=CP,2=FE`; `FactUnit 2=CP,3=FE,4=기타`(ProcType/Location 명 접두 근거). 화면 열=BizUnit, 실적=FactUnit |
| I | 부문 → 공정열 소스 | ✅ | 단일 Template 아님(FE는 다수 Template). 열=`EVDM_TPDPOPLocation`(BizUnit별). §7 BizUnit 기준으로 재설계 완료 |
| J | 재공품(WIP)="현재 위치" 도출 | ⬜ | `DailyProdPlan.ProcLocSeq`는 1유닛=다수행(전체 라우팅)이라 위치 카운트 불가 → 실적 기반 근사 적용. 정확한 프론티어 공정 로직 + 열 소스(ProcLoc/ProcType) 최종 확정 필요 |
| K | 작업호기 vs 재공품 모집단 | ◐ | `WorkStatus`로 구분(작업중=active, 착수~미완료=wip). 코드 의미 확정 시 종료(→ G와 동일 의존) |

> **남은 핵심 미해결 3건**: E(StopType 코드명), G/K(WorkStatus 코드 의미 — 운영 확인), J(WIP 현재위치
> 로직·열 소스). 모두 "코드 의미/업무 정의" 영역으로, 운영 담당 확인 또는 코드 마스터 추가 발굴이 필요하다.
> 그 외 A·D·F·H·I는 검증 완료되어 쿼리에 반영됨.

---

## 9. 구현 노트 (Next.js)

### 7.1 공통 DB 모듈로 추출 권고 — `frontend/lib/db.ts`
기존 라우트 3곳에 `getPool()`이 중복되어 있다. 신규 대시보드 라우트는 공통 모듈을 쓴다.

```ts
// frontend/lib/db.ts
import sql from 'mssql';

let cachedPool: sql.ConnectionPool | null = null;

export async function getPool(): Promise<sql.ConnectionPool> {
  if (cachedPool?.connected) return cachedPool;
  if (cachedPool) { try { await cachedPool.close(); } catch {} cachedPool = null; }

  const rawHost = process.env.DB_HOST || '127.0.0.1';
  let server = rawHost, port: number | undefined, instanceName: string | undefined;
  if (rawHost.includes('\\'))      { const [h, i] = rawHost.split('\\'); server = h; instanceName = i; }
  else if (rawHost.includes(':'))  { const [h, p] = rawHost.split(':');  server = h; port = Number(p) || undefined; }
  port = (process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined) || port;
  if (instanceName) port = undefined;

  cachedPool = await new sql.ConnectionPool({
    user: process.env.DB_USER, password: process.env.DB_PW,
    server, database: process.env.DB_NAME,
    ...(port ? { port } : {}),
    options: { encrypt: false, trustServerCertificate: true, ...(instanceName ? { instanceName } : {}) },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
  }).connect();
  return cachedPool;
}
```

### 7.2 라우트 스켈레톤 — `pages/api/dashboard/kpi-summary.ts`
```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import sql from 'mssql';
import { getPool } from '@/lib/db';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }
  const companySeq = Number(req.query.companySeq ?? 1);
  const factUnit   = Number(req.query.factUnit ?? 2);
  const year       = String(req.query.year ?? new Date().getFullYear());
  if (!/^\d{4}$/.test(year)) {
    return res.status(400).json({ ok: false, error: 'invalid year' });
  }

  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('CompanySeq', sql.Int, companySeq)
      .input('FactUnit',   sql.Int, factUnit)
      .input('Year',       sql.NVarChar(4), year)
      .query(/* §3의 6개 SELECT를 하나의 배치로 결합 */);
    // r.recordsets[0..5] 를 합쳐 단일 객체로 반환
    return res.status(200).json({ ok: true, data: /* mapped */ });
  } catch (err: any) {
    const status = err.code === 'ECONNREFUSED' ? 503 : 500;
    return res.status(status).json({ ok: false, error: 'Database query failed', code: err.code });
  }
}
```

### 7.3 클라이언트
`frontend/services/api.js`의 `get(path, params)` 그대로 사용:
```js
import api from '../services/api';
const summary = await api.get('/dashboard/kpi-summary', { companySeq: 1, factUnit: 2, year: 2026 });
```

### 7.4 갱신 주기
종합 모니터링은 KPI 성격상 5분 폴링 권장(`hooks/useAutoRefresh.js` 재사용). 실시간성이
필요한 위젯은 없음(실시간 작업현황은 별도 화면 `live-grid`가 담당).

---

## 10. 참고 — 기존 자산

| 자산 | 위치 | 용도 |
|------|------|------|
| POP 테이블 검증 스키마 | `frontend/analysis/pop-tables-db-analysis.md` | 본 명세 쿼리 근거 |
| 실시간 작업현황 SP 호출 | `pages/api/live-grid-improved.ts` | SP 호출 패턴(`evdm_TPDPOPLiveWorkStatusQuery`, ServiceSeq=2003284) |
| 공정 완료현황 SP 호출 | `pages/api/process-completion/index.ts` | `ModelName` 해석 SP(`evdm_TPDPOPDailyWorkProcTypeWorkEndQuery`, ServiceSeq=2003127) |
| POP 모니터링 KPI 설계 | `docs/pop-monitoring-research/02_kpi_design.md` | KPI 정의 참고 |
| 화면 활성화 진단 | `docs/pop-monitoring-research/08_screen_activation_findings.md` | POP 화면 4종 상태 |

# SQL / 저장 프로시저(SP) 호출 명세서 - POPNEW

## 개요

이 문서는 POPNEW 프로젝트 소스코드 내에서 실제로 호출되는 모든 SQL문과 저장 프로시저를 정리한 명세서입니다.

| 구분 | 경로 | 프레임워크 |
|------|------|------------|
| 프론트엔드 | `POPNEW/pop-monitoring-frontend` | Next.js (App Router) |
| 백엔드 | `POPNEW/pop-monitoring-backend` | NestJS |

---

# 1. 백엔드 (NestJS)

## 1.1 DB 연결 설정

**파일 위치:** `src/infra/mssql/mssql.service.ts`

### 연결 설정 (환경변수 기반)

```typescript
const pool = new sql.ConnectionPool({
  server: this.config.getOrThrow<string>('MSSQL_HOST'),
  port: getRequiredNumber(this.config, 'MSSQL_PORT'),
  user: this.config.getOrThrow<string>('MSSQL_USER'),
  password: this.config.getOrThrow<string>('MSSQL_PASSWORD'),
  database: this.config.getOrThrow<string>('MSSQL_DB'),
  options: {
    encrypt: getRequiredBoolean(this.config, 'MSSQL_ENCRYPT'),
    trustServerCertificate: getRequiredBoolean(this.config, 'MSSQL_TRUST_CERT'),
    enableArithAbort: true,
  },
  pool: {
    max: getRequiredNumber(this.config, 'MSSQL_POOL_MAX'),
    min: getRequiredNumber(this.config, 'MSSQL_POOL_MIN'),
    idleTimeoutMillis: getRequiredNumber(this.config, 'MSSQL_POOL_IDLE_TIMEOUT'),
  },
  requestTimeout: getRequiredNumber(this.config, 'MSSQL_REQUEST_TIMEOUT'),
});
```

**필수 환경변수:**

| 변수명 | 설명 |
|--------|------|
| `MSSQL_HOST` | DB 서버 호스트 |
| `MSSQL_PORT` | DB 포트 |
| `MSSQL_USER` | DB 사용자 |
| `MSSQL_PASSWORD` | DB 비밀번호 |
| `MSSQL_DB` | 데이터베이스명 |
| `MSSQL_ENCRYPT` | 암호화 여부 |
| `MSSQL_TRUST_CERT` | 인증서 신뢰 여부 |
| `MSSQL_POOL_MAX` | 연결 풀 최대 |
| `MSSQL_POOL_MIN` | 연결 풀 최소 |
| `MSSQL_POOL_IDLE_TIMEOUT` | 유휴 타임아웃 (ms) |
| `MSSQL_REQUEST_TIMEOUT` | 요청 타임아웃 (ms) |

---

## 1.2 MonitoringProcRepository.ts

**파일 위치:** `src/api/cp/assembly/monitoring/monitoring.proc.repository.ts`

---

### SP #1: evdm_TPDPOPLiveWorkStatusQuery

**용도:** 실시간 모니터링 데이터 조회

**메서드:** `findRealtimeData()`

```typescript
request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
request.input('xmlFlags', sql.Int, 2);
request.input('ServiceSeq', sql.Int, 2003284);
request.input('WorkingTag', sql.NVarChar(50), '');
request.input('CompanySeq', sql.Int, 1);
request.input('LanguageSeq', sql.Int, 1);
request.input('UserSeq', sql.Int, 603);
request.input('PgmSeq', sql.Int, 2003817);

const result = await request.execute('evdm_TPDPOPLiveWorkStatusQuery');
```

**파라미터:**

| 파라미터 | 타입 | 값 |
|----------|------|-----|
| xmlDocument | NVarChar(MAX) | XML 문자열 |
| xmlFlags | Int | 2 |
| ServiceSeq | Int | 2003284 |
| WorkingTag | NVarChar(50) | '' |
| CompanySeq | Int | 1 |
| LanguageSeq | Int | 1 |
| UserSeq | Int | 603 |
| PgmSeq | Int | 2003817 |

**XML 입력:**
```xml
<ROOT>
  <DataBlock1>
    <WorkingTag>A</WorkingTag>
    <IDX_NO>1</IDX_NO>
    <Status>0</Status>
    <DataSeq>1</DataSeq>
    <Selected>1</Selected>
    <TABLE_NAME>DataBlock1</TABLE_NAME>
    <IsChangedMst>0</IsChangedMst>
    <FactUnit>${factUnit}</FactUnit>
  </DataBlock1>
</ROOT>
```

**반환 타입:** `MonitoringProcColumnRowDbDto[]`

---

### SP #2: evdm_TPDPOPDailyWorkProcDailyWorkingQuery

**용도:** 일일 모니터링 데이터 조회

**메서드:** `findDailyData()`

```typescript
request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
request.input('xmlFlags', sql.Int, 2);
request.input('ServiceSeq', sql.Int, 0);
request.input('WorkingTag', sql.NVarChar(50), '');
request.input('CompanySeq', sql.Int, 1);
request.input('LanguageSeq', sql.Int, 1);
request.input('UserSeq', sql.Int, 0);
request.input('PgmSeq', sql.Int, 0);

const result = await request.execute('evdm_TPDPOPDailyWorkProcDailyWorkingQuery');
```

**파라미터:**

| 파라미터 | 타입 | 값 |
|----------|------|-----|
| xmlDocument | NVarChar(MAX) | XML 문자열 |
| xmlFlags | Int | 2 |
| ServiceSeq | Int | 0 |
| WorkingTag | NVarChar(50) | '' |
| CompanySeq | Int | 1 |
| LanguageSeq | Int | 1 |
| UserSeq | Int | 0 |
| PgmSeq | Int | 0 |

**XML 입력:**
```xml
<ROOT>
  <DataBlock1>
    <WorkingTag>A</WorkingTag>
    <IDX_NO>1</IDX_NO>
    <Status>0</Status>
    <DataSeq>1</DataSeq>
    <Selected>1</Selected>
    <TABLE_NAME>DataBlock1</TABLE_NAME>
    <IsChangedMst>0</IsChangedMst>
    <FactUnit>${factUnit}</FactUnit>
    <WorkingDate>${workingDate}</WorkingDate>
  </DataBlock1>
</ROOT>
```

**반환 타입:** `MonitoringProcColumnRowDbDto[]`

---

### SP #3: evdm_TPDPOPUnitWorkStatusMonQuery

**용도:** 공정 상태 조회

**메서드:** `findProcesses()`

```typescript
request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
request.input('xmlFlags', sql.Int, 2);
request.input('ServiceSeq', sql.Int, 2003284);
request.input('WorkingTag', sql.NVarChar(50), '');
request.input('CompanySeq', sql.Int, 1);
request.input('LanguageSeq', sql.Int, 1);
request.input('UserSeq', sql.Int, 603);
request.input('PgmSeq', sql.Int, 2003814);

const query = `
  SET LANGUAGE Korean;
  exec evdm_TPDPOPUnitWorkStatusMonQuery
    @xmlDocument=@xmlDocument,
    @xmlFlags=@xmlFlags,
    @ServiceSeq=@ServiceSeq,
    @WorkingTag=@WorkingTag,
    @CompanySeq=@CompanySeq,
    @LanguageSeq=@LanguageSeq,
    @UserSeq=@UserSeq,
    @PgmSeq=@PgmSeq
`;

const result = await request.query(query);
```

**파라미터:**

| 파라미터 | 타입 | 값 |
|----------|------|-----|
| xmlDocument | NVarChar(MAX) | XML 문자열 |
| xmlFlags | Int | 2 |
| ServiceSeq | Int | 2003284 |
| WorkingTag | NVarChar(50) | '' |
| CompanySeq | Int | 1 |
| LanguageSeq | Int | 1 |
| UserSeq | Int | 603 |
| PgmSeq | Int | 2003814 |

**XML 입력:**
```xml
<ROOT>
  <DataBlock1>
    <WorkingTag>A</WorkingTag>
    <IDX_NO>1</IDX_NO>
    <Status>0</Status>
    <DataSeq>1</DataSeq>
    <Selected>1</Selected>
    <TABLE_NAME>DataBlock1</TABLE_NAME>
    <IsChangedMst>0</IsChangedMst>
    <FactUnit>${factUnit}</FactUnit>
  </DataBlock1>
</ROOT>
```

**특이사항:** `SET LANGUAGE Korean;` 선행 실행 (날짜 변환 오류 방지)

**반환 타입:** `MonitoringUnitProcessStatusDbDto[]`

---

### SP #4: evdm_TPDPOPUnitWorkDelayMonQuery

**용도:** 대기/재공 공정 상태 조회

**메서드:** `findWaitingProcesses()`

```typescript
request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
request.input('xmlFlags', sql.Int, 2);
request.input('ServiceSeq', sql.Int, 2003284);
request.input('WorkingTag', sql.NVarChar(50), '');
request.input('CompanySeq', sql.Int, 1);
request.input('LanguageSeq', sql.Int, 1);
request.input('UserSeq', sql.Int, 603);
request.input('PgmSeq', sql.Int, 2003814);

const query = `
  SET LANGUAGE Korean;
  exec evdm_TPDPOPUnitWorkDelayMonQuery
    @xmlDocument=@xmlDocument,
    @xmlFlags=@xmlFlags,
    @ServiceSeq=@ServiceSeq,
    @WorkingTag=@WorkingTag,
    @CompanySeq=@CompanySeq,
    @LanguageSeq=@LanguageSeq,
    @UserSeq=@UserSeq,
    @PgmSeq=@PgmSeq
`;

const result = await request.query(query);
```

**파라미터:** SP #3과 동일

**특이사항:** `SET LANGUAGE Korean;` 선행 실행 (날짜 변환 오류 방지)

**반환 타입:** `MonitoringUnitProcessStatusDbDto[]`

---

### SP #5: evdm_SPDPOPModelSerialDailyQuery

**용도:** 호기 목록 조회

**메서드:** `findUnitList()`

```typescript
request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
request.input('xmlFlags', sql.Int, 2);
request.input('ServiceSeq', sql.Int, 2003267);
request.input('WorkingTag', sql.NVarChar(50), '');
request.input('CompanySeq', sql.Int, 1);
request.input('LanguageSeq', sql.Int, 1);
request.input('UserSeq', sql.Int, 0);
request.input('PgmSeq', sql.Int, 2003796);

const result = await request.execute('evdm_SPDPOPModelSerialDailyQuery');
```

**파라미터:**

| 파라미터 | 타입 | 값 |
|----------|------|-----|
| xmlDocument | NVarChar(MAX) | XML 문자열 |
| xmlFlags | Int | 2 |
| ServiceSeq | Int | 2003267 |
| WorkingTag | NVarChar(50) | '' |
| CompanySeq | Int | 1 |
| LanguageSeq | Int | 1 |
| UserSeq | Int | 0 |
| PgmSeq | Int | 2003796 |

**XML 입력:**
```xml
<ROOT>
  <DataBlock1>
    <WorkingTag />
    <IDX_NO>1</IDX_NO>
    <DataSeq>1</DataSeq>
    <Status>0</Status>
    <Selected>1</Selected>
    <TABLE_NAME>DataBlock1</TABLE_NAME>
    <ProdPlanMonth>${prodPlanMonth}</ProdPlanMonth>
    <FactUnit>${factUnit}</FactUnit>
    <ModelSeq>${modelSeq}</ModelSeq>
    <SerialNo>${serialNo}</SerialNo>
  </DataBlock1>
</ROOT>
```

**반환 타입:** `MonitoringUnitListResponseDto[]`

**출력 컬럼:**

| 컬럼명 | 설명 |
|--------|------|
| `ProdPlanSeq` | 생산계획 시퀀스 |
| `ProdPlanNo` | 생산계획 번호 |
| `ModelSeq` | 모델 시퀀스 |
| `ModelName` | 모델명 |
| `SerialNo` | 호기 번호 |
| `FactUnit` | 공장 유닛 |
| `RecentWorkingDate` | 최근 작업일 |
| `SpecSeq` | 사양 시퀀스 |

---

### SP #6: evdm_SPDPOPModelSerialProcTrackQuery

**용도:** 특정 호기 공정 상세 조회

**메서드:** `findUnitDetail()`

```typescript
request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
request.input('xmlFlags', sql.Int, 2);
request.input('ServiceSeq', sql.Int, 2003267);
request.input('WorkingTag', sql.NVarChar(50), '');
request.input('CompanySeq', sql.Int, 1);
request.input('LanguageSeq', sql.Int, 1);
request.input('UserSeq', sql.Int, 0);
request.input('PgmSeq', sql.Int, 2003796);

const result = await request.execute('evdm_SPDPOPModelSerialProcTrackQuery');
```

**파라미터:**

| 파라미터 | 타입 | 값 |
|----------|------|-----|
| xmlDocument | NVarChar(MAX) | XML 문자열 |
| xmlFlags | Int | 2 |
| ServiceSeq | Int | 2003267 |
| WorkingTag | NVarChar(50) | '' |
| CompanySeq | Int | 1 |
| LanguageSeq | Int | 1 |
| UserSeq | Int | 0 |
| PgmSeq | Int | 2003796 |

**XML 입력:**
```xml
<ROOT>
  <DataBlock1>
    <WorkingTag />
    <IDX_NO>1</IDX_NO>
    <DataSeq>1</DataSeq>
    <Status>0</Status>
    <Selected>0</Selected>
    <ModelSeq>${modelSeq}</ModelSeq>
    <SerialNo>${serialNo}</SerialNo>
    <ProdPlanSeq>${prodPlanSeq}</ProdPlanSeq>
    <SpecSeq>${specSeq}</SpecSeq>
    <FactUnit>${factUnit}</FactUnit>
    <WorkingENDDate>${workingEndDate}</WorkingENDDate>
    <TABLE_NAME>DataBlock1</TABLE_NAME>
  </DataBlock1>
</ROOT>
```

**반환 타입:** `MonitoringUnitDetailDbDto[]`

---

# 2. 프론트엔드 (Next.js)

## 2.1 API 호출 구조

프론트엔드는 DB에 직접 연결하지 않고, 백엔드 API를 호출합니다.

**기본 URL:** `process.env.NEXT_PUBLIC_API_URL`

---

## 2.2 cpGridApi.ts

**파일 위치:** `app/(protected)/monit/cp/_lib/cpGridApi.ts`

### 호출 API 엔드포인트

| 엔드포인트 | 메서드 | 용도 | 백엔드 SP |
|------------|--------|------|-----------|
| `/api/cp/assembly/monitoring/realtime` | GET | 실시간 모니터링 | evdm_TPDPOPLiveWorkStatusQuery |
| `/api/cp/assembly/monitoring/daily` | GET | 일일 모니터링 | evdm_TPDPOPDailyWorkProcDailyWorkingQuery |
| `/api/cp/assembly/monitoring/processes` | GET | 공정 상태 | evdm_TPDPOPUnitWorkStatusMonQuery |
| `/api/cp/assembly/monitoring/processes/waiting` | GET | 대기/재공 상태 | evdm_TPDPOPUnitWorkDelayMonQuery |
| `/api/cp/assembly/monitoring/units` | GET | 호기 목록 | evdm_SPDPOPModelSerialDailyQuery |

**쿼리 파라미터:**

| 파라미터 | 타입 | 설명 | 사용 엔드포인트 |
|----------|------|------|-----------------|
| `factUnit` | number | 공장 유닛 | 모든 엔드포인트 |
| `date` | string | 날짜 (YYYY-MM-DD) | daily |

---

## 2.3 api.ts (Track)

**파일 위치:** `app/(protected)/track/_lib/api.ts`

### 호출 API 엔드포인트

| 엔드포인트 | 메서드 | 용도 | 백엔드 SP |
|------------|--------|------|-----------|
| `/api/cp/assembly/monitoring/units` | GET | 호기 목록 | evdm_SPDPOPModelSerialDailyQuery |
| `/api/cp/assembly/monitoring/units/detail` | GET | 호기 상세 | evdm_SPDPOPModelSerialProcTrackQuery |

**units/detail 쿼리 파라미터:**

| 파라미터 | 타입 | 필수 | 설명 |
|----------|------|------|------|
| `modelSeq` | number | Y | 모델 시퀀스 |
| `prodPlanSeq` | number | Y | 생산계획 시퀀스 |
| `serialNo` | string | Y | 호기 번호 |

---

# 3. API 엔드포인트 - SP 매핑 요약

**컨트롤러:** `MonitoringController` (`/api/cp/assembly/monitoring`)

| API 엔드포인트 | HTTP | 저장 프로시저 | 용도 |
|----------------|------|---------------|------|
| `/` | GET | evdm_TPDPOPLiveWorkStatusQuery | 전체 현황 (기본: 실시간) |
| `/realtime` | GET | evdm_TPDPOPLiveWorkStatusQuery | 실시간 모니터링 |
| `/daily` | GET | evdm_TPDPOPDailyWorkProcDailyWorkingQuery | 일일 모니터링 |
| `/processes` | GET | evdm_TPDPOPUnitWorkStatusMonQuery | 공정 상태 |
| `/processes/waiting` | GET | evdm_TPDPOPUnitWorkDelayMonQuery | 대기/재공 상태 |
| `/units` | GET | evdm_SPDPOPModelSerialDailyQuery | 호기 목록 |
| `/units/detail` | GET | evdm_SPDPOPModelSerialProcTrackQuery | 호기 상세 |

---

# 4. 저장 프로시저 요약

| SP명 | 용도 | ServiceSeq | PgmSeq |
|------|------|------------|--------|
| `evdm_TPDPOPLiveWorkStatusQuery` | 실시간 작업 상태 | 2003284 | 2003817 |
| `evdm_TPDPOPDailyWorkProcDailyWorkingQuery` | 일일 작업 현황 | 0 | 0 |
| `evdm_TPDPOPUnitWorkStatusMonQuery` | 공정 상태 모니터링 | 2003284 | 2003814 |
| `evdm_TPDPOPUnitWorkDelayMonQuery` | 대기/재공 모니터링 | 2003284 | 2003814 |
| `evdm_SPDPOPModelSerialDailyQuery` | 월별 호기 목록 | 2003267 | 2003796 |
| `evdm_SPDPOPModelSerialProcTrackQuery` | 호기 공정 추적 | 2003267 | 2003796 |

---

# 5. 공통 서비스 파라미터

| SP | ServiceSeq | CompanySeq | LanguageSeq | UserSeq | PgmSeq |
|----|------------|------------|-------------|---------|--------|
| LiveWorkStatus | 2003284 | 1 | 1 | 603 | 2003817 |
| DailyWorkProc | 0 | 1 | 1 | 0 | 0 |
| UnitWorkStatus | 2003284 | 1 | 1 | 603 | 2003814 |
| UnitWorkDelay | 2003284 | 1 | 1 | 603 | 2003814 |
| ModelSerialDaily | 2003267 | 1 | 1 | 0 | 2003796 |
| ModelSerialProcTrack | 2003267 | 1 | 1 | 0 | 2003796 |

---

# 6. 데이터 흐름도

```
┌─────────────────────────────────────────────────────────────────┐
│                  프론트엔드 (Next.js App Router)                 │
├─────────────────────────────────────────────────────────────────┤
│  cpGridApi.ts                                                   │
│  ├─ fetchCpGrid('monitoring', 'realtime')                       │
│  │   → GET /api/cp/assembly/monitoring/realtime                 │
│  ├─ fetchCpGrid('monitoring', 'daily')                          │
│  │   → GET /api/cp/assembly/monitoring/daily                    │
│  ├─ fetchCpGrid('monitoring', 'processes')                      │
│  │   → GET /api/cp/assembly/monitoring/processes                │
│  └─ fetchCpGrid('monitoring', 'processes-waiting')              │
│      → GET /api/cp/assembly/monitoring/processes/waiting        │
│                                                                 │
│  api.ts (Track)                                                 │
│  ├─ fetchUnits()                                                │
│  │   → GET /api/cp/assembly/monitoring/units                    │
│  └─ fetchUnitDetail()                                           │
│      → GET /api/cp/assembly/monitoring/units/detail             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      백엔드 (NestJS)                             │
├─────────────────────────────────────────────────────────────────┤
│  MonitoringController                                           │
│  └── MonitoringService                                          │
│       └── MonitoringProcRepository                              │
│            ├─ findRealtimeData()                                │
│            │   → evdm_TPDPOPLiveWorkStatusQuery                 │
│            ├─ findDailyData()                                   │
│            │   → evdm_TPDPOPDailyWorkProcDailyWorkingQuery      │
│            ├─ findProcesses()                                   │
│            │   → evdm_TPDPOPUnitWorkStatusMonQuery              │
│            ├─ findWaitingProcesses()                            │
│            │   → evdm_TPDPOPUnitWorkDelayMonQuery               │
│            ├─ findUnitList()                                    │
│            │   → evdm_SPDPOPModelSerialDailyQuery               │
│            └─ findUnitDetail()                                  │
│                → evdm_SPDPOPModelSerialProcTrackQuery           │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    MS SQL Server                                 │
├─────────────────────────────────────────────────────────────────┤
│  저장 프로시저: 6개                                              │
│  - evdm_TPDPOPLiveWorkStatusQuery                               │
│  - evdm_TPDPOPDailyWorkProcDailyWorkingQuery                    │
│  - evdm_TPDPOPUnitWorkStatusMonQuery                            │
│  - evdm_TPDPOPUnitWorkDelayMonQuery                             │
│  - evdm_SPDPOPModelSerialDailyQuery                             │
│  - evdm_SPDPOPModelSerialProcTrackQuery                         │
└─────────────────────────────────────────────────────────────────┘
```

---

# 7. 특이사항

1. **SET LANGUAGE Korean**
   - `evdm_TPDPOPUnitWorkStatusMonQuery`와 `evdm_TPDPOPUnitWorkDelayMonQuery` 호출 시 날짜 변환 오류 방지를 위해 `SET LANGUAGE Korean;` 선행 실행

2. **XML Escape 처리**
   - `escapeXml()` 유틸 함수를 사용하여 XML 인젝션 방지

3. **ModelName 필터링**
   - `findUnitList()`에서 ModelName에 'COMMON' 포함된 항목 제외

4. **재시도 로직**
   - 프론트엔드 API 호출 시 지수 백오프 기반 재시도 (최대 24회)

---

*문서 생성일: 2026-01-24*

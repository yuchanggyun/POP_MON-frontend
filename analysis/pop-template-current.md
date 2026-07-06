# POP 공정 템플릿 현황 분석

> 분석일: 2026-01-24
> 분석 방법: DB 직접 조회 + 소스코드 역공학
> 데이터베이스: evdm (MSSQL) @ 172.18.100.206:14233

---

## 1. POP 공정 관련 테이블 식별

### 1.1 핵심 테이블 목록 (DB 조회 확인)

| 카테고리 | 테이블명 | 컬럼수 | 설명 |
|----------|----------|--------|------|
| 템플릿 마스터 | `EVDM_TPDPOPTemplate` | 7 | 공정 템플릿 기본 정보 |
| 템플릿 항목 | `EVDM_TPDPOPTemplateItem` | 9 | 템플릿별 공정 순서 정의 |
| 템플릿 계획 | `EVDM_TPDPOPTemplatePlan` | 14 | 템플릿별 작업 일정 계획 |
| 공정유형 | `EVDM_TPDPOPProcType` | 6 | 공정 유형 마스터 |
| 공정유형 항목 | `EVDM_TPDPOPProcTypeItem` | 26 | 공정유형별 상세 항목 |
| 기본공정 | `EVDM_TPDPOPBaseProcess` | 8 | 공정 마스터 |
| 생산계획 | `EVDM_TPDPOPDailyProdPlan` | 24 | 일일 생산 계획 (작업 지시) |
| 작업실적 | `EVDM_TPDPOPDailyWork` | 20 | 공정별 작업 실적 |
| 작업자실적 | `EVDM_TPDPOPDailyWorker` | 19 | 작업자별 실적 |
| 작업세부 | `EVDM_TPDPOPDailyWorkSub` | 10 | 작업 시작/종료 세부 기록 |

---

### 1.2 공정 템플릿 테이블 (DB 구조 확인)

#### EVDM_TPDPOPTemplate

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| ClassSeq | int | YES | NO | 분류 시퀀스 |
| TemplateSeq | int | YES | NO | 템플릿 시퀀스 |
| TemplateName | nvarchar(100) | NO | YES | 템플릿명 |
| LastUserSeq | int | NO | NO | 최종 수정자 |
| LastDateTime | datetime | NO | NO | 최종 수정일시 |
| Remark | nvarchar(100) | NO | YES | 비고 |

#### EVDM_TPDPOPTemplateItem

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| TemplateSeq | int | YES | NO | 템플릿 시퀀스 (FK) |
| Serl | int | YES | NO | 순번 |
| ProcTypeSeq | int | NO | NO | 공정유형 시퀀스 (FK) |
| ProcNo | int | NO | NO | 공정 번호 |
| IsLastProc | nchar(100) | NO | NO | 최종 공정 여부 |
| ToProcNo | int | NO | NO | 다음 공정 번호 |
| LastUserSeq | int | NO | YES | 최종 수정자 |
| LastDateTime | datetime | NO | YES | 최종 수정일시 |

#### EVDM_TPDPOPTemplatePlan

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| TemplateSeq | int | YES | NO | 템플릿 시퀀스 |
| TemplatProcNo | nvarchar(100) | YES | NO | 템플릿 공정번호 |
| ProcTypeSeq | int | YES | NO | 공정유형 시퀀스 |
| ProcTypeProcNo | nvarchar(100) | YES | NO | 공정유형 공정번호 |
| ProcSeq | int | YES | NO | 공정 시퀀스 |
| ProcLocSeq | int | NO | YES | 공정 위치 시퀀스 |
| WorkStrDay | nvarchar(100) | NO | YES | 작업 시작일 |
| WorkStrTime | nvarchar(100) | NO | YES | 작업 시작시간 |
| WorkEndDay | nvarchar(100) | NO | YES | 작업 종료일 |
| WorkEndTime | nvarchar(100) | NO | YES | 작업 종료시간 |
| WorkerQty | decimal | NO | YES | 작업자 수 |
| LastUserSeq | int | NO | YES | 최종 수정자 |
| LastDateTime | datetime | NO | YES | 최종 수정일시 |

---

### 1.3 공정 마스터 테이블 (DB 구조 확인)

#### EVDM_TPDPOPProcType

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| ProcTypeSeq | int | YES | NO | 공정유형 시퀀스 |
| ProcTypeName | nvarchar(100) | NO | NO | 공정유형명 |
| LastUserSeq | int | NO | NO | 최종 수정자 |
| LastDateTime | datetime | NO | NO | 최종 수정일시 |
| Remark | nvarchar(100) | NO | NO | 비고 |

#### EVDM_TPDPOPProcTypeItem

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| ProcTypeSeq | int | YES | NO | 공정유형 시퀀스 |
| Serl | int | YES | NO | 순번 |
| ProcSeq | int | NO | YES | 공정 시퀀스 |
| ProcNo | int | NO | YES | 공정 번호 |
| IsProcQC | nchar(100) | NO | YES | QC 공정 여부 |
| IsLastProc | nchar(100) | NO | YES | 최종 공정 여부 |
| IsBNProc | nchar(100) | NO | YES | BN 공정 여부 |
| OverLapRate | decimal | NO | YES | 중복율 |
| ToProcNo | int | NO | YES | 다음 공정 번호 |
| StdWorkTime | decimal | NO | YES | 표준 작업시간 |
| StdWorkMan | decimal | NO | YES | 표준 작업인원 |
| ... | ... | ... | ... | (26개 컬럼) |

#### EVDM_TPDPOPBaseProcess

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| ProcSeq | int | YES | NO | 공정 시퀀스 |
| ProcName | nvarchar(100) | NO | NO | 공정명 |
| LastUserSeq | int | NO | NO | 최종 수정자 |
| LastDateTime | datetime | NO | NO | 최종 수정일시 |
| FileSeq | int | NO | YES | 파일 시퀀스 |
| FileName | nvarchar(100) | NO | YES | 파일명 |
| Remark | nvarchar(100) | NO | YES | 비고 |

---

### 1.4 작업 지시/실적 테이블 (DB 구조 확인)

#### EVDM_TPDPOPDailyProdPlan

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| PoPProcSeq | int | YES | NO | POP 공정 시퀀스 |
| PoPProcSerl | int | YES | NO | POP 공정 순번 |
| ProdPlanSeq | int | YES | NO | 생산계획 시퀀스 |
| ItemClassSeq | int | NO | YES | 품목분류 시퀀스 |
| ModelSeq | int | NO | YES | 모델 시퀀스 |
| SerialNo | nvarchar(200) | NO | YES | 호기 번호 |
| WorkOrderSeq | int | NO | YES | 작업지시 시퀀스 |
| WorkOrderSerl | int | NO | YES | 작업지시 순번 |
| **TemplateSeq** | int | NO | NO | **템플릿 시퀀스 (FK)** |
| **TemplatProcNo** | nvarchar(50) | NO | YES | **템플릿 공정번호 (FK)** |
| TemplatToProcNo | nvarchar(50) | NO | YES | 템플릿 다음공정번호 |
| ProcTypeSeq | int | NO | YES | 공정유형 시퀀스 |
| ProcTypeProcNo | nvarchar(50) | NO | YES | 공정유형 공정번호 |
| ProcTypeToProcNo | nvarchar(50) | NO | YES | 공정유형 다음공정번호 |
| ProcSeq | int | NO | YES | 공정 시퀀스 |
| ProcLocSeq | int | NO | YES | 공정위치 시퀀스 |
| SrtDate | nchar(8) | NO | YES | 시작일 |
| SrtTime | nchar(8) | NO | YES | 시작시간 |
| EndDate | nchar(8) | NO | YES | 종료일 |
| EndTime | nchar(8) | NO | YES | 종료시간 |
| ShipDate | nchar(8) | NO | YES | 출하일 |
| LastUserSeq | int | NO | YES | 최종 수정자 |
| LastDateTime | datetime | NO | YES | 최종 수정일시 |

#### EVDM_TPDPOPDailyWork

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| WorkSeq | int | YES | NO | 작업 시퀀스 |
| FactUnit | int | YES | NO | 공장 유닛 |
| ProdPlanSeq | int | YES | NO | 생산계획 시퀀스 (FK) |
| PoPProcSeq | int | YES | NO | POP 공정 시퀀스 |
| ProcTypeSeq | int | YES | NO | 공정유형 시퀀스 |
| ProcSeq | int | YES | NO | 공정 시퀀스 |
| WorkType | int | NO | YES | 작업 유형 |
| WorkOutName | nvarchar(50) | NO | YES | 외주명 |
| WorkingSTDate | nvarchar(8) | NO | YES | 작업 시작일 |
| WorkingSTTime | nvarchar(8) | NO | YES | 작업 시작시간 |
| WorkingENDDate | nvarchar(8) | NO | YES | 작업 종료일 |
| WorkingENDTime | nvarchar(8) | NO | YES | 작업 종료시간 |
| ToTWorkTime | nvarchar(8) | NO | YES | 총 작업시간 |
| ToTWorkerCNT | int | NO | YES | 총 작업자수 |
| WorkStatus | int | NO | YES | 작업 상태 |
| EndYN | nchar(1) | NO | YES | 완료 여부 |
| StopType | int | NO | YES | 중지 유형 |
| LastUserSeq | int | NO | YES | 최종 수정자 |
| LastDateTime | datetime | NO | YES | 최종 수정일시 |

#### EVDM_TPDPOPDailyWorker

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| WorkSeq | int | YES | NO | 작업 시퀀스 (FK) |
| WorkSerl | int | YES | NO | 작업 순번 |
| DeptSeq | int | NO | YES | 부서 시퀀스 |
| EmpSeq | int | YES | NO | 사원 시퀀스 |
| EmpSerl | int | YES | NO | 사원 순번 |
| WorkingDate | nchar(8) | NO | YES | 작업일 |
| WorkingHourFr | nchar(8) | NO | YES | 시작 시간 |
| WorkingHourTo | nchar(8) | NO | YES | 종료 시간 |
| TotalWorkingHour | nchar(8) | NO | YES | 총 작업시간 |
| WorkingIssue | nvarchar(200) | NO | YES | 작업 이슈 |
| WorkStatus | int | NO | YES | 작업 상태 |
| ActualQty | decimal | NO | YES | 실적 수량 |
| ProcErrorYN | nchar(2) | NO | YES | 공정 에러 여부 |
| ... | ... | ... | ... | (19개 컬럼) |

#### EVDM_TPDPOPDailyWorkSub

| 컬럼명 | 타입 | PK | Nullable | 설명 |
|--------|------|-----|----------|------|
| CompanySeq | int | YES | NO | 회사 시퀀스 |
| WorkSeq | int | YES | NO | 작업 시퀀스 (FK) |
| WorkSerl | int | YES | NO | 작업 순번 |
| StartDate | nvarchar(8) | NO | YES | 시작일 |
| StartTime | nvarchar(8) | NO | YES | 시작시간 |
| EndDate | nvarchar(8) | NO | YES | 종료일 |
| EndTime | nvarchar(8) | NO | YES | 종료시간 |
| WorkStatus | int | NO | YES | 작업 상태 |
| LastUserSeq | int | NO | YES | 최종 수정자 |
| LastDateTime | datetime | NO | YES | 최종 수정일시 |

---

## 2. 테이블 관계 분석

### 2.1 ERD (Entity Relationship Diagram)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                            [공정 템플릿 계층]                                      │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌─────────────────────┐     ┌─────────────────────┐     ┌─────────────────────┐│
│  │ EVDM_TPDPOPTemplate │────►│ EVDM_TPDPOPTemplate │────►│ EVDM_TPDPOPTemplate ││
│  │       (마스터)       │     │       Item          │     │       Plan          ││
│  ├─────────────────────┤     ├─────────────────────┤     ├─────────────────────┤│
│  │ CompanySeq (PK)     │     │ CompanySeq (PK)     │     │ CompanySeq (PK)     ││
│  │ ClassSeq (PK)       │     │ TemplateSeq (PK,FK) │     │ TemplateSeq (PK,FK) ││
│  │ TemplateSeq (PK)    │     │ Serl (PK)           │     │ TemplatProcNo (PK)  ││
│  │ TemplateName        │     │ ProcTypeSeq (FK)    │     │ ProcTypeSeq (PK)    ││
│  └─────────────────────┘     │ ProcNo              │     │ ProcSeq (PK)        ││
│                              │ ToProcNo            │     │ WorkStrDay/Time     ││
│                              │ IsLastProc          │     │ WorkEndDay/Time     ││
│                              └─────────────────────┘     └─────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       │ TemplateSeq
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                            [작업 지시 계층]                                       │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌─────────────────────────────────┐                                            │
│  │ EVDM_TPDPOPDailyProdPlan        │                                            │
│  │          (생산계획/작업지시)       │                                            │
│  ├─────────────────────────────────┤                                            │
│  │ CompanySeq (PK)                 │                                            │
│  │ PoPProcSeq (PK)                 │                                            │
│  │ ProdPlanSeq (PK)                │                                            │
│  │ TemplateSeq (FK) ──────────────►│ EVDM_TPDPOPTemplateItem                    │
│  │ TemplatProcNo (FK) ────────────►│ (직접 참조 - 버전 없음!)                      │
│  │ ProcTypeSeq (FK)                │                                            │
│  │ ProcSeq (FK)                    │                                            │
│  │ ModelSeq, SerialNo              │                                            │
│  └─────────────────────────────────┘                                            │
│                  │                                                               │
│                  │ ProdPlanSeq                                                   │
│                  ▼                                                               │
└─────────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                            [실적 수집 계층]                                       │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌─────────────────────────┐     ┌─────────────────────────┐                    │
│  │ EVDM_TPDPOPDailyWork    │────►│ EVDM_TPDPOPDailyWorker  │                    │
│  │       (작업실적)         │     │       (작업자실적)       │                    │
│  ├─────────────────────────┤     ├─────────────────────────┤                    │
│  │ CompanySeq (PK)         │     │ CompanySeq (PK)         │                    │
│  │ WorkSeq (PK)            │     │ WorkSeq (PK,FK)         │                    │
│  │ ProdPlanSeq (FK)        │     │ WorkSerl (PK)           │                    │
│  │ ProcTypeSeq             │     │ EmpSeq (PK)             │                    │
│  │ ProcSeq                 │     │ TotalWorkingHour        │                    │
│  │ WorkStatus              │     │ ActualQty               │                    │
│  │ EndYN                   │     └─────────────────────────┘                    │
│  └─────────────────────────┘                                                    │
│             │                                                                    │
│             │ WorkSeq                                                            │
│             ▼                                                                    │
│  ┌─────────────────────────┐                                                    │
│  │ EVDM_TPDPOPDailyWorkSub │                                                    │
│  │       (작업세부)         │                                                    │
│  ├─────────────────────────┤                                                    │
│  │ CompanySeq (PK)         │                                                    │
│  │ WorkSeq (PK,FK)         │                                                    │
│  │ WorkSerl (PK)           │                                                    │
│  │ StartDate/Time          │                                                    │
│  │ EndDate/Time            │                                                    │
│  │ WorkStatus              │                                                    │
│  └─────────────────────────┘                                                    │
└─────────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────┐
│                            [공정 마스터 계층]                                     │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌─────────────────────────┐     ┌─────────────────────────┐                    │
│  │ EVDM_TPDPOPProcType     │────►│ EVDM_TPDPOPProcTypeItem │                    │
│  │       (공정유형)         │     │       (공정유형상세)     │                    │
│  ├─────────────────────────┤     ├─────────────────────────┤                    │
│  │ CompanySeq (PK)         │     │ CompanySeq (PK)         │                    │
│  │ ProcTypeSeq (PK)        │     │ ProcTypeSeq (PK,FK)     │                    │
│  │ ProcTypeName            │     │ Serl (PK)               │                    │
│  └─────────────────────────┘     │ ProcSeq (FK)            │                    │
│                                  │ StdWorkTime             │                    │
│  ┌─────────────────────────┐     │ StdWorkMan              │                    │
│  │ EVDM_TPDPOPBaseProcess  │◄────│ ...                     │                    │
│  │       (기본공정)         │     └─────────────────────────┘                    │
│  ├─────────────────────────┤                                                    │
│  │ CompanySeq (PK)         │                                                    │
│  │ ProcSeq (PK)            │                                                    │
│  │ ProcName                │                                                    │
│  └─────────────────────────┘                                                    │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 FK 관계 및 참조 무결성

**DB 조회 결과: 명시적 FK 제약조건 없음**

```sql
-- FK 조회 쿼리 실행 결과
-- POP 관련 테이블에서 명시적 FK 관계가 발견되지 않음
-- 모든 관계는 논리적 관계(애플리케이션 레벨)로 관리됨
```

**논리적 FK 관계 (소스코드 기반 확인):**

| 자식 테이블 | 컬럼 | 부모 테이블 | 컬럼 |
|------------|------|------------|------|
| EVDM_TPDPOPTemplateItem | TemplateSeq | EVDM_TPDPOPTemplate | TemplateSeq |
| EVDM_TPDPOPTemplateItem | ProcTypeSeq | EVDM_TPDPOPProcType | ProcTypeSeq |
| EVDM_TPDPOPDailyProdPlan | TemplateSeq | EVDM_TPDPOPTemplate | TemplateSeq |
| EVDM_TPDPOPDailyProdPlan | ProcTypeSeq | EVDM_TPDPOPProcType | ProcTypeSeq |
| EVDM_TPDPOPDailyWork | ProdPlanSeq | EVDM_TPDPOPDailyProdPlan | ProdPlanSeq |
| EVDM_TPDPOPDailyWorker | WorkSeq | EVDM_TPDPOPDailyWork | WorkSeq |
| EVDM_TPDPOPDailyWorkSub | WorkSeq | EVDM_TPDPOPDailyWork | WorkSeq |

---

## 3. 현재 문제점 파악

### 3.1 핵심 문제: 템플릿 직접 참조

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                            문제 구조                                            │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│                      EVDM_TPDPOPTemplateItem                                    │
│                      (현재 시점의 템플릿)                                         │
│                              │                                                   │
│              ┌───────────────┼───────────────┐                                  │
│              │               │               │                                  │
│              ▼               ▼               ▼                                  │
│      ┌─────────────┐ ┌─────────────┐ ┌─────────────┐                           │
│      │ 2024년 작업  │ │ 2025년 작업  │ │ 2026년 작업  │                           │
│      │ (완료)      │ │ (진행중)     │ │ (신규)      │                           │
│      └─────────────┘ └─────────────┘ └─────────────┘                           │
│              │               │               │                                  │
│              └───────────────┼───────────────┘                                  │
│                              │                                                   │
│                              ▼                                                   │
│                    모든 작업이 동일한 템플릿 참조                                   │
│                    템플릿 변경 시 모든 작업에 영향!                                  │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 공정 템플릿 변경 시나리오 분석

#### 시나리오 1: 공정 추가

| 영향 | 현재 동작 | 문제점 |
|------|-----------|--------|
| 기존 작업 | 새 공정이 템플릿에서 조회됨 | 기존 작업에 없던 공정이 표시될 수 있음 |
| 신규 작업 | 새 공정 포함 | 정상 |

**예상 이슈:**
- 기존 작업의 진행률 계산 오류 (분모 변경)
- 화면에 빈 공정이 표시될 수 있음

#### 시나리오 2: 공정 삭제

| 영향 | 현재 동작 | 문제점 |
|------|-----------|--------|
| 기존 작업 | 삭제된 공정이 템플릿에서 조회 안됨 | 기존 실적이 화면에 표시 안될 수 있음 |
| 신규 작업 | 삭제된 공정 제외 | 정상 |

**예상 이슈:**
- 기존 작업의 실적 데이터 누락 표시
- JOIN 실패로 데이터 조회 불가

#### 시나리오 3: 공정 순서 변경 (ProcNo, ToProcNo)

| 영향 | 현재 동작 | 문제점 |
|------|-----------|--------|
| 기존 작업 | ToProcNo가 변경되어 새 순서로 표시 | 실제 진행 순서와 화면 순서 불일치 |
| 신규 작업 | 새 순서 적용 | 정상 |

**예상 이슈:**
- 기존 작업의 공정 순서가 갑자기 변경
- 사용자 혼란 및 보고서 데이터 불일치

#### 시나리오 4: 공정 정보 수정 (StdWorkTime, StdWorkMan 등)

| 영향 | 현재 동작 | 문제점 |
|------|-----------|--------|
| 기존 작업 | 표준 정보 변경 시 기존 작업에도 반영 | 과거 기준과 불일치 |
| 신규 작업 | 새 정보 적용 | 정상 |

### 3.3 데이터 정합성 이슈

**1. DailyProdPlan의 템플릿 참조 문제:**

```sql
-- 현재 JOIN 구조 (ProcBlockRepository.java에서 추출)
JOIN EVDM_TPDPOPTemplateItem AS TI
  ON POP.CompanySeq = TI.CompanySeq
 AND POP.TemplateSeq = TI.TemplateSeq
 AND POP.TemplatProcNo = TI.ProcNo
```

- 작업 지시 시점의 템플릿이 아닌 **현재** 템플릿 참조
- 템플릿 항목 삭제 시 INNER JOIN 실패로 데이터 누락

**2. 공정 순서 조회 방식:**

```sql
-- 현재 ROW_NUMBER 계산
ROW_NUMBER() OVER (
  PARTITION BY ...
  ORDER BY CONVERT(INT, TI.ProcNo), CONVERT(INT, TI.ToProcNo)
)
```

- 현재 템플릿의 ProcNo, ToProcNo로 순서 결정
- 템플릿 순서 변경 시 기존 작업의 화면 순서도 변경됨

**3. 명시적 FK 없음:**

- DB 레벨에서 참조 무결성 보장 안됨
- 템플릿 삭제 시 고아(orphan) 데이터 발생 가능

---

## 4. 이력 관리 테이블 현황

DB 조회 결과 모든 주요 테이블에 대응하는 Log 테이블 존재:

| 원본 테이블 | 로그 테이블 | 설명 |
|------------|------------|------|
| EVDM_TPDPOPTemplate | EVDM_TPDPOPTemplateLog | 템플릿 변경 이력 |
| EVDM_TPDPOPTemplateItem | EVDM_TPDPOPTemplateItemLog | 템플릿 항목 변경 이력 |
| EVDM_TPDPOPTemplatePlan | EVDM_TPDPOPTemplatePlanLog | 템플릿 계획 변경 이력 |
| EVDM_TPDPOPProcType | EVDM_TPDPOPProcTypeLog | 공정유형 변경 이력 |
| EVDM_TPDPOPProcTypeItem | EVDM_TPDPOPProcTypeItemLog | 공정유형 항목 변경 이력 |
| EVDM_TPDPOPDailyWork | EVDM_TPDPOPDailyWorkLog | 작업 변경 이력 |
| EVDM_TPDPOPDailyWorker | EVDM_TPDPOPDailyWorkerLog | 작업자 변경 이력 |

**Log 테이블 공통 컬럼:**
- `LogSeq` - 로그 시퀀스
- `LogUserSeq` - 변경 사용자
- `LogDateTime` - 변경 일시
- `LogType` - 변경 유형 (I/U/D)
- `LogPgmSeq` - 변경 프로그램

---

## 5. 권장 개선 방안

### Option A: 스냅샷 방식

**구현:**
- 작업 지시 시점에 템플릿 정보를 `EVDM_TPDPOPDailyProdPlan`에 복사
- 추가 컬럼: `SnapshotProcNo`, `SnapshotToProcNo`, `SnapshotIsLastProc`

**장점:**
- 완전 독립, 변경 영향 없음
- 구현 단순
- 기존 테이블 구조 큰 변경 없음

**단점:**
- 데이터 중복
- 템플릿 오류 수정 시 기존 작업에 반영 불가

---

### Option B: 버전 관리 방식 (권장)

**구현:**

```sql
-- EVDM_TPDPOPTemplateItem에 버전 컬럼 추가
ALTER TABLE EVDM_TPDPOPTemplateItem ADD VersionNo INT NOT NULL DEFAULT 1;

-- EVDM_TPDPOPDailyProdPlan에 버전 참조 추가
ALTER TABLE EVDM_TPDPOPDailyProdPlan ADD TemplateVersionNo INT;
```

**장점:**
- 중복 최소화
- 이력 추적 가능
- Log 테이블 활용 가능
- 필요 시 특정 버전 조회 가능

**단점:**
- 구현 복잡도 증가
- 기존 코드 수정 필요

---

### Option C: 유효 기간 방식

**구현:**

```sql
-- EVDM_TPDPOPTemplateItem에 유효기간 컬럼 추가
ALTER TABLE EVDM_TPDPOPTemplateItem
  ADD EffectiveFrom DATE NOT NULL DEFAULT '19000101',
  ADD EffectiveTo DATE NOT NULL DEFAULT '99991231';
```

**장점:**
- 시계열 관리 용이
- 미래 변경 사전 등록 가능

**단점:**
- 날짜 관리 복잡
- 같은 날 여러 변경 시 처리 어려움

---

## 6. 다음 단계

1. **설계 방향 결정**
   - 위 3가지 옵션 중 선택
   - 이해관계자 협의

2. **상세 설계 문서 작성**
   - 테이블 변경 스키마
   - 마이그레이션 계획
   - 코드 수정 범위

3. **영향도 분석**
   - 변경되는 SP 목록
   - Frontend 수정 범위

---

*분석 완료: 2026-01-24*
*DB 조회 기반 검증 완료*

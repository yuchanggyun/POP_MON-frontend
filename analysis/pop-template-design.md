# POP 공정 템플릿 유연성 확보를 위한 DB 설계안

> 작성일: 2026-01-24
> 기반 분석: pop-template-current.md, pop-tables-db-analysis.md
> 데이터베이스: evdm (MSSQL)

---

## 개요

### 설계 목표
1. 공정 템플릿 변경이 기존 작업에 영향을 주지 않도록 격리
2. 템플릿 변경 이력 추적 가능
3. 필요 시 과거 시점의 템플릿 재현 가능
4. 기존 시스템과의 호환성 유지

### 선택된 방식: **버전 관리 방식 (Option B)**

**선택 이유:**
- 데이터 중복 최소화
- Log 테이블(기존)과 연계 가능
- 유연한 버전 조회
- 진행중 작업에 선택적 반영 가능

---

## 1. 테이블 구조 설계

### 1.1 신규 테이블: 템플릿 버전 마스터

```sql
-- 템플릿 버전 관리 테이블
CREATE TABLE EVDM_TPDPOPTemplateVersion (
    CompanySeq          INT             NOT NULL,
    TemplateSeq         INT             NOT NULL,
    VersionNo           INT             NOT NULL,       -- 버전 번호 (1, 2, 3...)
    VersionName         NVARCHAR(100)   NULL,           -- 버전명 (예: "2026년 1월 개정")
    EffectiveDate       NCHAR(8)        NOT NULL,       -- 효력 시작일 (YYYYMMDD)
    Status              NCHAR(1)        NOT NULL,       -- 상태 (A:Active, I:Inactive, D:Draft)
    CreateUserSeq       INT             NOT NULL,       -- 생성자
    CreateDateTime      DATETIME        NOT NULL,       -- 생성일시
    ApproveUserSeq      INT             NULL,           -- 승인자
    ApproveDateTime     DATETIME        NULL,           -- 승인일시
    Remark              NVARCHAR(500)   NULL,           -- 변경 사유

    CONSTRAINT PK_TPDPOPTemplateVersion
        PRIMARY KEY (CompanySeq, TemplateSeq, VersionNo)
);

-- 인덱스: 효력일 기준 조회
CREATE INDEX IX_TPDPOPTemplateVersion_EffectiveDate
    ON EVDM_TPDPOPTemplateVersion (CompanySeq, TemplateSeq, EffectiveDate, Status);
```

### 1.2 기존 테이블 수정: 템플릿 항목

```sql
-- EVDM_TPDPOPTemplateItem에 버전 컬럼 추가
ALTER TABLE EVDM_TPDPOPTemplateItem
    ADD VersionNo INT NOT NULL DEFAULT 1;

-- PK 변경 (VersionNo 포함)
-- 기존 PK: (CompanySeq, TemplateSeq, Serl)
-- 신규 PK: (CompanySeq, TemplateSeq, VersionNo, Serl)
ALTER TABLE EVDM_TPDPOPTemplateItem
    DROP CONSTRAINT PK_TPDPOPTemplateItem;

ALTER TABLE EVDM_TPDPOPTemplateItem
    ADD CONSTRAINT PK_TPDPOPTemplateItem
    PRIMARY KEY (CompanySeq, TemplateSeq, VersionNo, Serl);
```

### 1.3 기존 테이블 수정: 생산계획 (작업지시)

```sql
-- EVDM_TPDPOPDailyProdPlan에 버전 참조 추가
ALTER TABLE EVDM_TPDPOPDailyProdPlan
    ADD TemplateVersionNo INT NULL;

-- 인덱스 추가
CREATE INDEX IX_TPDPOPDailyProdPlan_TemplateVersion
    ON EVDM_TPDPOPDailyProdPlan (CompanySeq, TemplateSeq, TemplateVersionNo);
```

### 1.4 신규 테이블: 템플릿 변경 이력 (상세)

```sql
-- 템플릿 변경 상세 이력 (기존 Log 테이블 보완)
CREATE TABLE EVDM_TPDPOPTemplateChangeHistory (
    ChangeSeq           INT IDENTITY    NOT NULL,       -- 변경 시퀀스
    CompanySeq          INT             NOT NULL,
    TemplateSeq         INT             NOT NULL,
    FromVersionNo       INT             NOT NULL,       -- 변경 전 버전
    ToVersionNo         INT             NOT NULL,       -- 변경 후 버전
    ChangeType          NCHAR(1)        NOT NULL,       -- A:추가, M:수정, D:삭제, R:순서변경
    ChangeTarget        NVARCHAR(50)    NOT NULL,       -- 변경 대상 (ProcTypeSeq, ProcNo 등)
    ChangeDetail        NVARCHAR(MAX)   NULL,           -- 변경 상세 (JSON)
    ChangeUserSeq       INT             NOT NULL,
    ChangeDateTime      DATETIME        NOT NULL,

    CONSTRAINT PK_TPDPOPTemplateChangeHistory PRIMARY KEY (ChangeSeq)
);

-- 인덱스
CREATE INDEX IX_TPDPOPTemplateChangeHistory_Template
    ON EVDM_TPDPOPTemplateChangeHistory (CompanySeq, TemplateSeq, ChangeDateTime);
```

### 1.5 전체 테이블 구조 요약

| 테이블 | 유형 | 설명 |
|--------|------|------|
| `EVDM_TPDPOPTemplate` | 기존 | 템플릿 마스터 (변경 없음) |
| `EVDM_TPDPOPTemplateVersion` | **신규** | 템플릿 버전 관리 |
| `EVDM_TPDPOPTemplateItem` | 수정 | VersionNo 컬럼 추가 |
| `EVDM_TPDPOPTemplatePlan` | 수정 | VersionNo 컬럼 추가 (선택) |
| `EVDM_TPDPOPDailyProdPlan` | 수정 | TemplateVersionNo 컬럼 추가 |
| `EVDM_TPDPOPTemplateChangeHistory` | **신규** | 변경 이력 상세 |

---

## 2. ERD (Entity Relationship Diagram)

### 2.1 AS-IS (현재 구조)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              AS-IS: 직접 참조 구조                               │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌─────────────────────┐          ┌─────────────────────┐                       │
│  │ EVDM_TPDPOPTemplate │─────────►│ EVDM_TPDPOPTemplate │                       │
│  │      (마스터)        │          │       Item          │                       │
│  ├─────────────────────┤          ├─────────────────────┤                       │
│  │ CompanySeq (PK)     │          │ CompanySeq (PK)     │                       │
│  │ TemplateSeq (PK)    │          │ TemplateSeq (PK)    │◄──────┐               │
│  │ TemplateName        │          │ Serl (PK)           │       │               │
│  └─────────────────────┘          │ ProcTypeSeq         │       │               │
│                                   │ ProcNo              │       │               │
│                                   │ ToProcNo            │       │               │
│                                   └─────────────────────┘       │               │
│                                            ▲                    │               │
│                                            │                    │               │
│                                   ┌────────┴────────┐           │               │
│                                   │  직접 참조      │           │               │
│                                   │  (버전 없음!)   │           │               │
│                                   └────────┬────────┘           │               │
│                                            │                    │               │
│  ┌─────────────────────────────────────────┴──────┐             │               │
│  │ EVDM_TPDPOPDailyProdPlan                       │             │               │
│  │              (생산계획/작업지시)                  │─────────────┘               │
│  ├────────────────────────────────────────────────┤                             │
│  │ CompanySeq (PK)                                │                             │
│  │ ProdPlanSeq (PK)                               │                             │
│  │ TemplateSeq (FK) ──────────────────────────────┤  ◄── 현재 템플릿 참조        │
│  │ TemplatProcNo (FK)                             │      (과거 버전 조회 불가)    │
│  └────────────────────────────────────────────────┘                             │
│                                                                                  │
│  문제점:                                                                         │
│  ┌─────────────────────────────────────────────────────────────────────────────┐│
│  │ 1. 템플릿 변경 시 모든 작업(과거/현재/미래)에 영향                              ││
│  │ 2. 과거 작업의 원래 공정 정보 조회 불가                                        ││
│  │ 3. 공정 삭제 시 기존 실적 데이터 JOIN 실패                                     ││
│  └─────────────────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 TO-BE (개선 구조)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              TO-BE: 버전 관리 구조                               │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌─────────────────────┐     ┌─────────────────────┐     ┌─────────────────────┐│
│  │ EVDM_TPDPOPTemplate │────►│ EVDM_TPDPOPTemplate │────►│ EVDM_TPDPOPTemplate ││
│  │      (마스터)        │     │      Version        │     │       Item          ││
│  ├─────────────────────┤     │      [신규]         │     │      [수정]         ││
│  │ CompanySeq (PK)     │     ├─────────────────────┤     ├─────────────────────┤│
│  │ TemplateSeq (PK)    │     │ CompanySeq (PK)     │     │ CompanySeq (PK)     ││
│  │ TemplateName        │     │ TemplateSeq (PK,FK) │     │ TemplateSeq (PK,FK) ││
│  └─────────────────────┘     │ VersionNo (PK)      │     │ VersionNo (PK,FK)   ││
│                              │ VersionName         │     │ Serl (PK)           ││
│                              │ EffectiveDate       │     │ ProcTypeSeq         ││
│                              │ Status (A/I/D)      │     │ ProcNo              ││
│                              └─────────────────────┘     │ ToProcNo            ││
│                                        │                 └─────────────────────┘│
│                                        │ VersionNo                              │
│                                        ▼                                        │
│  ┌────────────────────────────────────────────────────────────────────────────┐ │
│  │ EVDM_TPDPOPDailyProdPlan                                                   │ │
│  │              (생산계획/작업지시) [수정]                                       │ │
│  ├────────────────────────────────────────────────────────────────────────────┤ │
│  │ CompanySeq (PK)                                                            │ │
│  │ ProdPlanSeq (PK)                                                           │ │
│  │ TemplateSeq (FK) ──────────────────────────────────────────────────────────┤ │
│  │ TemplateVersionNo (FK) [신규] ─────────────────────────────────────────────┤ │
│  │ TemplatProcNo (FK)                                                         │ │
│  └────────────────────────────────────────────────────────────────────────────┘ │
│                          │                                                      │
│                          │ 특정 버전 참조                                        │
│                          ▼                                                      │
│  ┌────────────────────────────────────────────────────────────────────────────┐ │
│  │                                                                            │ │
│  │  버전1 (2024-01)    버전2 (2025-06)    버전3 (2026-01)                      │ │
│  │  ┌──────────────┐   ┌──────────────┐   ┌──────────────┐                    │ │
│  │  │ A → B → C    │   │ A → B → D    │   │ A → B → D → E│                    │ │
│  │  │ (공정 3개)   │   │ (C→D 교체)   │   │ (E 추가)     │                    │ │
│  │  └──────────────┘   └──────────────┘   └──────────────┘                    │ │
│  │        │                  │                  │                              │ │
│  │        ▼                  ▼                  ▼                              │ │
│  │  2024년 작업       2025년 작업        2026년 작업                            │ │
│  │  (버전1 유지)      (버전2 유지)       (버전3 사용)                            │ │
│  │                                                                            │ │
│  └────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                  │
│  장점:                                                                           │
│  ┌─────────────────────────────────────────────────────────────────────────────┐│
│  │ 1. 템플릿 변경이 기존 작업에 영향 없음                                         ││
│  │ 2. 과거 작업의 원래 공정 정보 완벽 조회                                        ││
│  │ 3. 변경 이력 추적 가능                                                        ││
│  │ 4. 필요 시 진행중 작업에 선택적 반영 가능                                      ││
│  └─────────────────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 2.3 주요 변경 포인트 비교

| 항목 | AS-IS | TO-BE |
|------|-------|-------|
| 템플릿 참조 | TemplateSeq만 사용 | TemplateSeq + VersionNo |
| 버전 관리 | 없음 | TemplateVersion 테이블 |
| 기존 작업 영향 | 모든 작업 영향 | 해당 버전만 영향 |
| 과거 조회 | 불가 | 가능 |
| 이력 추적 | Log 테이블만 | Log + ChangeHistory |
| JOIN 쿼리 | 단순 | VersionNo 조건 추가 |

---

## 3. 마이그레이션 전략

### 3.1 단계별 적용 계획

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              마이그레이션 단계                                    │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  [Phase 1] 준비 단계                                                             │
│  ├── 1.1 신규 테이블 생성 (TemplateVersion, ChangeHistory)                       │
│  ├── 1.2 기존 테이블 컬럼 추가 (VersionNo, TemplateVersionNo)                    │
│  └── 1.3 기존 데이터 초기화 (VersionNo = 1)                                      │
│                                                                                  │
│  [Phase 2] 데이터 변환                                                           │
│  ├── 2.1 기존 템플릿 → 버전 1로 등록                                             │
│  ├── 2.2 기존 작업지시 → TemplateVersionNo = 1 설정                              │
│  └── 2.3 데이터 정합성 검증                                                      │
│                                                                                  │
│  [Phase 3] 애플리케이션 수정                                                     │
│  ├── 3.1 SP 수정 (버전 조건 추가)                                                │
│  ├── 3.2 Frontend API 수정                                                       │
│  └── 3.3 테스트 및 검증                                                          │
│                                                                                  │
│  [Phase 4] 전환                                                                  │
│  ├── 4.1 병행 운영 기간                                                          │
│  ├── 4.2 모니터링 및 이슈 대응                                                   │
│  └── 4.3 완전 전환                                                               │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Phase 1: 준비 단계 SQL

```sql
-- 1.1 신규 테이블 생성
-- (위 1.1, 1.4 섹션 참조)

-- 1.2 기존 테이블 컬럼 추가
ALTER TABLE EVDM_TPDPOPTemplateItem
    ADD VersionNo INT NOT NULL DEFAULT 1;

ALTER TABLE EVDM_TPDPOPTemplatePlan
    ADD VersionNo INT NOT NULL DEFAULT 1;

ALTER TABLE EVDM_TPDPOPDailyProdPlan
    ADD TemplateVersionNo INT NULL;

-- 1.3 초기 버전 데이터 생성
INSERT INTO EVDM_TPDPOPTemplateVersion (
    CompanySeq, TemplateSeq, VersionNo, VersionName,
    EffectiveDate, Status, CreateUserSeq, CreateDateTime, Remark
)
SELECT DISTINCT
    CompanySeq,
    TemplateSeq,
    1 AS VersionNo,
    N'초기 버전' AS VersionName,
    FORMAT(GETDATE(), 'yyyyMMdd') AS EffectiveDate,
    'A' AS Status,
    1 AS CreateUserSeq,
    GETDATE() AS CreateDateTime,
    N'마이그레이션 시 자동 생성' AS Remark
FROM EVDM_TPDPOPTemplate;
```

### 3.3 Phase 2: 데이터 변환 SQL

```sql
-- 2.1 기존 작업지시에 버전 번호 설정
UPDATE EVDM_TPDPOPDailyProdPlan
SET TemplateVersionNo = 1
WHERE TemplateVersionNo IS NULL;

-- 2.2 데이터 정합성 검증
-- 템플릿 버전이 없는 작업지시 확인
SELECT
    PP.CompanySeq,
    PP.ProdPlanSeq,
    PP.TemplateSeq,
    PP.TemplateVersionNo,
    TV.VersionNo AS VersionExists
FROM EVDM_TPDPOPDailyProdPlan PP
LEFT JOIN EVDM_TPDPOPTemplateVersion TV
    ON PP.CompanySeq = TV.CompanySeq
    AND PP.TemplateSeq = TV.TemplateSeq
    AND PP.TemplateVersionNo = TV.VersionNo
WHERE TV.VersionNo IS NULL;

-- 템플릿 항목이 없는 버전 확인
SELECT
    TV.CompanySeq,
    TV.TemplateSeq,
    TV.VersionNo,
    COUNT(TI.Serl) AS ItemCount
FROM EVDM_TPDPOPTemplateVersion TV
LEFT JOIN EVDM_TPDPOPTemplateItem TI
    ON TV.CompanySeq = TI.CompanySeq
    AND TV.TemplateSeq = TI.TemplateSeq
    AND TV.VersionNo = TI.VersionNo
GROUP BY TV.CompanySeq, TV.TemplateSeq, TV.VersionNo
HAVING COUNT(TI.Serl) = 0;
```

### 3.4 롤백 계획

```sql
-- 롤백 시나리오: 컬럼 및 테이블 제거
-- (필요 시에만 실행)

-- 1. 추가된 컬럼 제거
ALTER TABLE EVDM_TPDPOPDailyProdPlan DROP COLUMN TemplateVersionNo;
ALTER TABLE EVDM_TPDPOPTemplateItem DROP COLUMN VersionNo;
ALTER TABLE EVDM_TPDPOPTemplatePlan DROP COLUMN VersionNo;

-- 2. 신규 테이블 제거
DROP TABLE EVDM_TPDPOPTemplateChangeHistory;
DROP TABLE EVDM_TPDPOPTemplateVersion;
```

---

## 4. 구현 가이드

### 4.1 작업 지시 생성 시 로직

```javascript
// 작업 지시 생성 프로세스
async function createDailyProdPlan(params) {
    const { companySeq, templateSeq, modelSeq, serialNo } = params;

    // 1. 현재 활성화된 최신 버전 조회
    const currentVersion = await db.query(`
        SELECT TOP 1 VersionNo, EffectiveDate
        FROM EVDM_TPDPOPTemplateVersion
        WHERE CompanySeq = @companySeq
          AND TemplateSeq = @templateSeq
          AND Status = 'A'
          AND EffectiveDate <= FORMAT(GETDATE(), 'yyyyMMdd')
        ORDER BY VersionNo DESC
    `, { companySeq, templateSeq });

    // 2. 해당 버전의 템플릿 항목 조회
    const templateItems = await db.query(`
        SELECT *
        FROM EVDM_TPDPOPTemplateItem
        WHERE CompanySeq = @companySeq
          AND TemplateSeq = @templateSeq
          AND VersionNo = @versionNo
        ORDER BY ProcNo
    `, { companySeq, templateSeq, versionNo: currentVersion.VersionNo });

    // 3. 작업 지시 생성 (버전 번호 포함)
    for (const item of templateItems) {
        await db.execute(`
            INSERT INTO EVDM_TPDPOPDailyProdPlan (
                CompanySeq, ProdPlanSeq, TemplateSeq,
                TemplateVersionNo,  -- 신규: 버전 번호
                TemplatProcNo, ProcTypeSeq, ...
            ) VALUES (
                @companySeq, @prodPlanSeq, @templateSeq,
                @versionNo,  -- 현재 버전 저장
                @procNo, @procTypeSeq, ...
            )
        `, {
            companySeq,
            prodPlanSeq: generateSeq(),
            templateSeq,
            versionNo: currentVersion.VersionNo,  // 버전 고정
            procNo: item.ProcNo,
            procTypeSeq: item.ProcTypeSeq,
            // ...
        });
    }
}
```

### 4.2 공정 템플릿 변경 시 프로세스

```javascript
// 템플릿 변경 프로세스 (새 버전 생성)
async function updateTemplate(params) {
    const { companySeq, templateSeq, changes, userId } = params;

    // 1. 현재 최신 버전 조회
    const currentVersion = await getCurrentVersion(companySeq, templateSeq);
    const newVersionNo = currentVersion.VersionNo + 1;

    // 2. 새 버전 생성
    await db.execute(`
        INSERT INTO EVDM_TPDPOPTemplateVersion (
            CompanySeq, TemplateSeq, VersionNo, VersionName,
            EffectiveDate, Status, CreateUserSeq, CreateDateTime, Remark
        ) VALUES (
            @companySeq, @templateSeq, @newVersionNo, @versionName,
            @effectiveDate, 'D',  -- Draft 상태로 생성
            @userId, GETDATE(), @remark
        )
    `, {
        companySeq, templateSeq, newVersionNo,
        versionName: `버전 ${newVersionNo}`,
        effectiveDate: params.effectiveDate,
        userId,
        remark: params.changeReason
    });

    // 3. 기존 버전의 항목 복사
    await db.execute(`
        INSERT INTO EVDM_TPDPOPTemplateItem (
            CompanySeq, TemplateSeq, VersionNo, Serl,
            ProcTypeSeq, ProcNo, IsLastProc, ToProcNo,
            LastUserSeq, LastDateTime
        )
        SELECT
            CompanySeq, TemplateSeq, @newVersionNo, Serl,
            ProcTypeSeq, ProcNo, IsLastProc, ToProcNo,
            @userId, GETDATE()
        FROM EVDM_TPDPOPTemplateItem
        WHERE CompanySeq = @companySeq
          AND TemplateSeq = @templateSeq
          AND VersionNo = @currentVersionNo
    `, { companySeq, templateSeq, newVersionNo, currentVersionNo: currentVersion.VersionNo, userId });

    // 4. 변경 사항 적용
    for (const change of changes) {
        switch (change.type) {
            case 'ADD':
                await addProcToVersion(companySeq, templateSeq, newVersionNo, change);
                break;
            case 'DELETE':
                await deleteProcFromVersion(companySeq, templateSeq, newVersionNo, change);
                break;
            case 'MODIFY':
                await modifyProcInVersion(companySeq, templateSeq, newVersionNo, change);
                break;
            case 'REORDER':
                await reorderProcsInVersion(companySeq, templateSeq, newVersionNo, change);
                break;
        }

        // 5. 변경 이력 기록
        await recordChangeHistory(companySeq, templateSeq, currentVersion.VersionNo, newVersionNo, change, userId);
    }

    // 6. 이전 버전 비활성화 및 새 버전 활성화 (승인 후)
    // await activateVersion(companySeq, templateSeq, newVersionNo);

    return { newVersionNo };
}
```

### 4.3 실적 수집 시 주의사항

```javascript
// 실적 조회 시 버전 고려
async function getWorkStatus(params) {
    const { companySeq, prodPlanSeq } = params;

    // 작업 지시 당시의 버전으로 템플릿 조회
    const result = await db.query(`
        SELECT
            PP.ProdPlanSeq,
            PP.TemplateSeq,
            PP.TemplateVersionNo,  -- 작업 지시 시점의 버전
            TI.ProcNo,
            TI.ProcTypeSeq,
            TI.ToProcNo,
            PT.ProcTypeName,
            W.WorkStatus,
            W.EndYN
        FROM EVDM_TPDPOPDailyProdPlan PP
        -- 버전 조건 추가!
        JOIN EVDM_TPDPOPTemplateItem TI
            ON PP.CompanySeq = TI.CompanySeq
            AND PP.TemplateSeq = TI.TemplateSeq
            AND PP.TemplateVersionNo = TI.VersionNo  -- 핵심: 버전으로 JOIN
            AND PP.TemplatProcNo = TI.ProcNo
        JOIN EVDM_TPDPOPProcType PT
            ON PP.CompanySeq = PT.CompanySeq
            AND PP.ProcTypeSeq = PT.ProcTypeSeq
        LEFT JOIN EVDM_TPDPOPDailyWork W
            ON PP.CompanySeq = W.CompanySeq
            AND PP.ProdPlanSeq = W.ProdPlanSeq
            AND PP.ProcTypeSeq = W.ProcTypeSeq
        WHERE PP.CompanySeq = @companySeq
          AND PP.ProdPlanSeq = @prodPlanSeq
        ORDER BY TI.ProcNo
    `, { companySeq, prodPlanSeq });

    return result;
}
```

### 4.4 SP 수정 예시

```sql
-- 기존 SP 수정: evdm_TPDPOPLiveWorkStatusQuery
-- 버전 조건 추가

ALTER PROCEDURE [dbo].[evdm_TPDPOPLiveWorkStatusQuery]
    @xmlDocument NVARCHAR(MAX),
    @xmlFlags INT = 0,
    @ServiceSeq INT = 0,
    @WorkingTag NVARCHAR(10) = ''
AS
BEGIN
    -- ... 기존 코드 ...

    SELECT
        PP.ProdPlanSeq,
        PP.TemplateSeq,
        PP.TemplateVersionNo,  -- 신규 추가
        TI.ProcNo,
        TI.ToProcNo,
        -- ...
    FROM EVDM_TPDPOPDailyProdPlan PP
    JOIN EVDM_TPDPOPTemplateItem TI
        ON PP.CompanySeq = TI.CompanySeq
        AND PP.TemplateSeq = TI.TemplateSeq
        AND ISNULL(PP.TemplateVersionNo, 1) = TI.VersionNo  -- 버전 조건 (하위호환)
        AND PP.TemplatProcNo = TI.ProcNo
    -- ... 나머지 JOIN ...

END
```

---

## 5. 검증 체크리스트

### 5.1 마이그레이션 전 검증

- [ ] 신규 테이블 생성 완료
- [ ] 기존 테이블 컬럼 추가 완료
- [ ] 초기 버전 데이터 생성 완료
- [ ] 기존 작업지시 버전 설정 완료
- [ ] 데이터 정합성 검증 통과

### 5.2 기능 검증

- [ ] 신규 작업 지시 시 버전 저장 확인
- [ ] 템플릿 변경 시 새 버전 생성 확인
- [ ] 기존 작업의 공정 정보 변경 없음 확인
- [ ] 실적 조회 시 올바른 버전 참조 확인
- [ ] 템플릿 이력 조회 기능 동작 확인

### 5.3 성능 검증

- [ ] 인덱스 적용 확인
- [ ] 쿼리 실행 계획 검토
- [ ] 대량 데이터 조회 성능 테스트

---

## 6. 부록

### 6.1 영향받는 SP 목록

| SP명 | 영향도 | 수정 내용 |
|------|--------|----------|
| evdm_TPDPOPLiveWorkStatusQuery | 높음 | 버전 JOIN 조건 추가 |
| evdm_TPDPOPDailyWorkProcDailyWorkingQuery | 높음 | 버전 JOIN 조건 추가 |
| evdm_TPDPOPDailyWorkQuery | 중간 | 버전 조건 추가 |
| evdm_POPFrontSetProcTemplateItem | 높음 | 버전 생성 로직 추가 |
| evdm_GetProcessTemplate | 높음 | 버전 파라미터 추가 |

### 6.2 영향받는 Frontend 파일

| 파일 | 영향도 | 수정 내용 |
|------|--------|----------|
| pages/api/pop/*.js | 높음 | 버전 파라미터 처리 |
| pages/mon/Livemonitor.js | 중간 | 데이터 구조 대응 |
| pages/track-v2.js | 중간 | 버전 표시 추가 |

---

*설계 완료: 2026-01-24*
*다음 단계: 이해관계자 검토 및 승인*

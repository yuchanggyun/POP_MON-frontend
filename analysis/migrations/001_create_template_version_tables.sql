/*
===============================================================================
POP 공정 템플릿 버전 관리 마이그레이션 스크립트
Phase 1: 테이블 생성 및 컬럼 추가
===============================================================================
실행 순서: 1/4
실행 환경: MS SQL Server
데이터베이스: evdm
작성일: 2026-01-24
===============================================================================
주의사항:
- 운영 적용 전 테스트 환경에서 반드시 검증
- 실행 전 백업 필수
- 트랜잭션 단위로 실행 권장
===============================================================================
*/

USE evdm;
GO

PRINT '=== Phase 1: 테이블 생성 및 컬럼 추가 시작 ==='
PRINT 'Start Time: ' + CONVERT(VARCHAR, GETDATE(), 120)
GO

-------------------------------------------------------------------------------
-- 1.1 신규 테이블: 템플릿 버전 마스터
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 1.1 EVDM_TPDPOPTemplateVersion 테이블 생성'

IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES
               WHERE TABLE_NAME = 'EVDM_TPDPOPTemplateVersion')
BEGIN
    CREATE TABLE EVDM_TPDPOPTemplateVersion (
        CompanySeq          INT             NOT NULL,
        TemplateSeq         INT             NOT NULL,
        VersionNo           INT             NOT NULL,
        VersionName         NVARCHAR(100)   NULL,
        EffectiveDate       NCHAR(8)        NOT NULL,
        Status              NCHAR(1)        NOT NULL DEFAULT 'A',
        CreateUserSeq       INT             NOT NULL,
        CreateDateTime      DATETIME        NOT NULL DEFAULT GETDATE(),
        ApproveUserSeq      INT             NULL,
        ApproveDateTime     DATETIME        NULL,
        Remark              NVARCHAR(500)   NULL,

        CONSTRAINT PK_TPDPOPTemplateVersion
            PRIMARY KEY (CompanySeq, TemplateSeq, VersionNo),

        CONSTRAINT CK_TPDPOPTemplateVersion_Status
            CHECK (Status IN ('A', 'I', 'D'))  -- A:Active, I:Inactive, D:Draft
    );

    PRINT '    테이블 생성 완료: EVDM_TPDPOPTemplateVersion'
END
ELSE
BEGIN
    PRINT '    테이블 이미 존재: EVDM_TPDPOPTemplateVersion (SKIP)'
END
GO

-- 인덱스 생성
IF NOT EXISTS (SELECT * FROM sys.indexes
               WHERE name = 'IX_TPDPOPTemplateVersion_EffectiveDate')
BEGIN
    CREATE INDEX IX_TPDPOPTemplateVersion_EffectiveDate
        ON EVDM_TPDPOPTemplateVersion (CompanySeq, TemplateSeq, EffectiveDate, Status);

    PRINT '    인덱스 생성 완료: IX_TPDPOPTemplateVersion_EffectiveDate'
END
GO

-------------------------------------------------------------------------------
-- 1.2 신규 테이블: 템플릿 변경 이력 상세
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 1.2 EVDM_TPDPOPTemplateChangeHistory 테이블 생성'

IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES
               WHERE TABLE_NAME = 'EVDM_TPDPOPTemplateChangeHistory')
BEGIN
    CREATE TABLE EVDM_TPDPOPTemplateChangeHistory (
        ChangeSeq           INT IDENTITY(1,1) NOT NULL,
        CompanySeq          INT             NOT NULL,
        TemplateSeq         INT             NOT NULL,
        FromVersionNo       INT             NOT NULL,
        ToVersionNo         INT             NOT NULL,
        ChangeType          NCHAR(1)        NOT NULL,
        ChangeTarget        NVARCHAR(50)    NOT NULL,
        ChangeDetail        NVARCHAR(MAX)   NULL,
        ChangeUserSeq       INT             NOT NULL,
        ChangeDateTime      DATETIME        NOT NULL DEFAULT GETDATE(),

        CONSTRAINT PK_TPDPOPTemplateChangeHistory
            PRIMARY KEY (ChangeSeq),

        CONSTRAINT CK_TPDPOPTemplateChangeHistory_ChangeType
            CHECK (ChangeType IN ('A', 'M', 'D', 'R'))  -- A:Add, M:Modify, D:Delete, R:Reorder
    );

    PRINT '    테이블 생성 완료: EVDM_TPDPOPTemplateChangeHistory'
END
ELSE
BEGIN
    PRINT '    테이블 이미 존재: EVDM_TPDPOPTemplateChangeHistory (SKIP)'
END
GO

-- 인덱스 생성
IF NOT EXISTS (SELECT * FROM sys.indexes
               WHERE name = 'IX_TPDPOPTemplateChangeHistory_Template')
BEGIN
    CREATE INDEX IX_TPDPOPTemplateChangeHistory_Template
        ON EVDM_TPDPOPTemplateChangeHistory (CompanySeq, TemplateSeq, ChangeDateTime);

    PRINT '    인덱스 생성 완료: IX_TPDPOPTemplateChangeHistory_Template'
END
GO

-------------------------------------------------------------------------------
-- 1.3 기존 테이블 수정: EVDM_TPDPOPTemplateItem에 VersionNo 추가
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 1.3 EVDM_TPDPOPTemplateItem에 VersionNo 컬럼 추가'

IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS
               WHERE TABLE_NAME = 'EVDM_TPDPOPTemplateItem'
               AND COLUMN_NAME = 'VersionNo')
BEGIN
    ALTER TABLE EVDM_TPDPOPTemplateItem
        ADD VersionNo INT NOT NULL DEFAULT 1;

    PRINT '    컬럼 추가 완료: EVDM_TPDPOPTemplateItem.VersionNo'
END
ELSE
BEGIN
    PRINT '    컬럼 이미 존재: EVDM_TPDPOPTemplateItem.VersionNo (SKIP)'
END
GO

-------------------------------------------------------------------------------
-- 1.4 기존 테이블 수정: EVDM_TPDPOPTemplatePlan에 VersionNo 추가
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 1.4 EVDM_TPDPOPTemplatePlan에 VersionNo 컬럼 추가'

IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS
               WHERE TABLE_NAME = 'EVDM_TPDPOPTemplatePlan'
               AND COLUMN_NAME = 'VersionNo')
BEGIN
    ALTER TABLE EVDM_TPDPOPTemplatePlan
        ADD VersionNo INT NOT NULL DEFAULT 1;

    PRINT '    컬럼 추가 완료: EVDM_TPDPOPTemplatePlan.VersionNo'
END
ELSE
BEGIN
    PRINT '    컬럼 이미 존재: EVDM_TPDPOPTemplatePlan.VersionNo (SKIP)'
END
GO

-------------------------------------------------------------------------------
-- 1.5 기존 테이블 수정: EVDM_TPDPOPDailyProdPlan에 TemplateVersionNo 추가
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 1.5 EVDM_TPDPOPDailyProdPlan에 TemplateVersionNo 컬럼 추가'

IF NOT EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS
               WHERE TABLE_NAME = 'EVDM_TPDPOPDailyProdPlan'
               AND COLUMN_NAME = 'TemplateVersionNo')
BEGIN
    ALTER TABLE EVDM_TPDPOPDailyProdPlan
        ADD TemplateVersionNo INT NULL;

    PRINT '    컬럼 추가 완료: EVDM_TPDPOPDailyProdPlan.TemplateVersionNo'
END
ELSE
BEGIN
    PRINT '    컬럼 이미 존재: EVDM_TPDPOPDailyProdPlan.TemplateVersionNo (SKIP)'
END
GO

-- 인덱스 생성
IF NOT EXISTS (SELECT * FROM sys.indexes
               WHERE name = 'IX_TPDPOPDailyProdPlan_TemplateVersion')
BEGIN
    CREATE INDEX IX_TPDPOPDailyProdPlan_TemplateVersion
        ON EVDM_TPDPOPDailyProdPlan (CompanySeq, TemplateSeq, TemplateVersionNo);

    PRINT '    인덱스 생성 완료: IX_TPDPOPDailyProdPlan_TemplateVersion'
END
GO

-------------------------------------------------------------------------------
-- 완료 메시지
-------------------------------------------------------------------------------
PRINT ''
PRINT '=== Phase 1 완료 ==='
PRINT 'End Time: ' + CONVERT(VARCHAR, GETDATE(), 120)
PRINT ''
PRINT '생성된 테이블:'
PRINT '  - EVDM_TPDPOPTemplateVersion'
PRINT '  - EVDM_TPDPOPTemplateChangeHistory'
PRINT ''
PRINT '수정된 테이블:'
PRINT '  - EVDM_TPDPOPTemplateItem (VersionNo 추가)'
PRINT '  - EVDM_TPDPOPTemplatePlan (VersionNo 추가)'
PRINT '  - EVDM_TPDPOPDailyProdPlan (TemplateVersionNo 추가)'
PRINT ''
PRINT '>>> 다음 단계: 002_migrate_existing_data.sql 실행'
GO

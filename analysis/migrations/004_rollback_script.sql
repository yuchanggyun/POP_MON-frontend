/*
===============================================================================
POP 공정 템플릿 버전 관리 마이그레이션 스크립트
Phase 4: 롤백 스크립트
===============================================================================
용도: 마이그레이션 롤백 시 사용
실행 환경: MS SQL Server
데이터베이스: evdm
작성일: 2026-01-24
===============================================================================
주의사항:
- 롤백 실행 시 버전 관리 관련 모든 데이터가 삭제됩니다
- 운영 환경에서는 신중하게 실행하세요
- 실행 전 반드시 백업
===============================================================================
*/

USE evdm;
GO

PRINT '=== 롤백 스크립트 시작 ==='
PRINT 'Start Time: ' + CONVERT(VARCHAR, GETDATE(), 120)
PRINT ''
PRINT '!!! 경고: 이 스크립트는 버전 관리 관련 모든 변경을 롤백합니다 !!!'
GO

-------------------------------------------------------------------------------
-- 확인 프롬프트 (주석 해제하여 사용)
-------------------------------------------------------------------------------
/*
DECLARE @Confirm NVARCHAR(10);
PRINT '롤백을 계속하려면 RAISERROR를 주석 처리하세요.';
RAISERROR('롤백 스크립트 실행 중단됨. 주석 처리 후 재실행하세요.', 16, 1);
RETURN;
*/
GO

-------------------------------------------------------------------------------
-- 4.1 생성된 SP 삭제
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 4.1 생성된 SP 삭제'

IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'evdm_GetTemplateVersionHistory')
BEGIN
    DROP PROCEDURE evdm_GetTemplateVersionHistory;
    PRINT '    삭제 완료: evdm_GetTemplateVersionHistory'
END

IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'evdm_GetProcessTemplateItems')
BEGIN
    DROP PROCEDURE evdm_GetProcessTemplateItems;
    PRINT '    삭제 완료: evdm_GetProcessTemplateItems'
END

IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'sp_ActivateTemplateVersion')
BEGIN
    DROP PROCEDURE sp_ActivateTemplateVersion;
    PRINT '    삭제 완료: sp_ActivateTemplateVersion'
END

IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'sp_CreateTemplateVersion')
BEGIN
    DROP PROCEDURE sp_CreateTemplateVersion;
    PRINT '    삭제 완료: sp_CreateTemplateVersion'
END
GO

-------------------------------------------------------------------------------
-- 4.2 생성된 뷰 삭제
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 4.2 생성된 뷰 삭제'

IF EXISTS (SELECT * FROM sys.views WHERE name = 'vw_TPDPOPTemplateItemWithVersion')
BEGIN
    DROP VIEW vw_TPDPOPTemplateItemWithVersion;
    PRINT '    삭제 완료: vw_TPDPOPTemplateItemWithVersion'
END
GO

-------------------------------------------------------------------------------
-- 4.3 생성된 함수 삭제
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 4.3 생성된 함수 삭제'

IF EXISTS (SELECT * FROM sys.objects WHERE name = 'fn_GetActiveTemplateVersion' AND type = 'FN')
BEGIN
    DROP FUNCTION fn_GetActiveTemplateVersion;
    PRINT '    삭제 완료: fn_GetActiveTemplateVersion'
END
GO

-------------------------------------------------------------------------------
-- 4.4 추가된 인덱스 삭제
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 4.4 추가된 인덱스 삭제'

IF EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_TPDPOPDailyProdPlan_TemplateVersion')
BEGIN
    DROP INDEX IX_TPDPOPDailyProdPlan_TemplateVersion ON EVDM_TPDPOPDailyProdPlan;
    PRINT '    삭제 완료: IX_TPDPOPDailyProdPlan_TemplateVersion'
END
GO

-------------------------------------------------------------------------------
-- 4.5 추가된 컬럼 삭제
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 4.5 추가된 컬럼 삭제'

-- EVDM_TPDPOPDailyProdPlan.TemplateVersionNo
IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_NAME = 'EVDM_TPDPOPDailyProdPlan'
           AND COLUMN_NAME = 'TemplateVersionNo')
BEGIN
    ALTER TABLE EVDM_TPDPOPDailyProdPlan DROP COLUMN TemplateVersionNo;
    PRINT '    삭제 완료: EVDM_TPDPOPDailyProdPlan.TemplateVersionNo'
END

-- EVDM_TPDPOPTemplatePlan.VersionNo
IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_NAME = 'EVDM_TPDPOPTemplatePlan'
           AND COLUMN_NAME = 'VersionNo')
BEGIN
    -- DEFAULT 제약조건 먼저 삭제
    DECLARE @DefaultConstraintPlan NVARCHAR(200);
    SELECT @DefaultConstraintPlan = dc.name
    FROM sys.default_constraints dc
    JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE c.name = 'VersionNo' AND OBJECT_NAME(c.object_id) = 'EVDM_TPDPOPTemplatePlan';

    IF @DefaultConstraintPlan IS NOT NULL
        EXEC('ALTER TABLE EVDM_TPDPOPTemplatePlan DROP CONSTRAINT ' + @DefaultConstraintPlan);

    ALTER TABLE EVDM_TPDPOPTemplatePlan DROP COLUMN VersionNo;
    PRINT '    삭제 완료: EVDM_TPDPOPTemplatePlan.VersionNo'
END

-- EVDM_TPDPOPTemplateItem.VersionNo
IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_NAME = 'EVDM_TPDPOPTemplateItem'
           AND COLUMN_NAME = 'VersionNo')
BEGIN
    -- DEFAULT 제약조건 먼저 삭제
    DECLARE @DefaultConstraintItem NVARCHAR(200);
    SELECT @DefaultConstraintItem = dc.name
    FROM sys.default_constraints dc
    JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE c.name = 'VersionNo' AND OBJECT_NAME(c.object_id) = 'EVDM_TPDPOPTemplateItem';

    IF @DefaultConstraintItem IS NOT NULL
        EXEC('ALTER TABLE EVDM_TPDPOPTemplateItem DROP CONSTRAINT ' + @DefaultConstraintItem);

    ALTER TABLE EVDM_TPDPOPTemplateItem DROP COLUMN VersionNo;
    PRINT '    삭제 완료: EVDM_TPDPOPTemplateItem.VersionNo'
END
GO

-------------------------------------------------------------------------------
-- 4.6 생성된 테이블 삭제
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 4.6 생성된 테이블 삭제'

IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'EVDM_TPDPOPTemplateChangeHistory')
BEGIN
    DROP TABLE EVDM_TPDPOPTemplateChangeHistory;
    PRINT '    삭제 완료: EVDM_TPDPOPTemplateChangeHistory'
END

IF EXISTS (SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'EVDM_TPDPOPTemplateVersion')
BEGIN
    DROP TABLE EVDM_TPDPOPTemplateVersion;
    PRINT '    삭제 완료: EVDM_TPDPOPTemplateVersion'
END
GO

-------------------------------------------------------------------------------
-- 완료 메시지
-------------------------------------------------------------------------------
PRINT ''
PRINT '=== 롤백 완료 ==='
PRINT 'End Time: ' + CONVERT(VARCHAR, GETDATE(), 120)
PRINT ''
PRINT '삭제된 항목:'
PRINT '  [테이블]'
PRINT '    - EVDM_TPDPOPTemplateVersion'
PRINT '    - EVDM_TPDPOPTemplateChangeHistory'
PRINT ''
PRINT '  [컬럼]'
PRINT '    - EVDM_TPDPOPTemplateItem.VersionNo'
PRINT '    - EVDM_TPDPOPTemplatePlan.VersionNo'
PRINT '    - EVDM_TPDPOPDailyProdPlan.TemplateVersionNo'
PRINT ''
PRINT '  [SP/함수/뷰]'
PRINT '    - fn_GetActiveTemplateVersion'
PRINT '    - sp_CreateTemplateVersion'
PRINT '    - sp_ActivateTemplateVersion'
PRINT '    - evdm_GetProcessTemplateItems'
PRINT '    - evdm_GetTemplateVersionHistory'
PRINT '    - vw_TPDPOPTemplateItemWithVersion'
GO

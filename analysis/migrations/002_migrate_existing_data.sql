/*
===============================================================================
POP 공정 템플릿 버전 관리 마이그레이션 스크립트
Phase 2: 기존 데이터 변환
===============================================================================
실행 순서: 2/4
실행 환경: MS SQL Server
데이터베이스: evdm
작성일: 2026-01-24
===============================================================================
주의사항:
- 001_create_template_version_tables.sql 실행 완료 후 실행
- 운영 적용 전 테스트 환경에서 반드시 검증
- 실행 전 백업 필수
===============================================================================
*/

USE evdm;
GO

PRINT '=== Phase 2: 기존 데이터 변환 시작 ==='
PRINT 'Start Time: ' + CONVERT(VARCHAR, GETDATE(), 120)
GO

-------------------------------------------------------------------------------
-- 2.1 기존 템플릿에 대한 버전 1 레코드 생성
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 2.1 기존 템플릿의 버전 1 레코드 생성'

BEGIN TRY
    BEGIN TRANSACTION;

    -- 이미 버전 레코드가 있는 템플릿 제외하고 삽입
    INSERT INTO EVDM_TPDPOPTemplateVersion (
        CompanySeq,
        TemplateSeq,
        VersionNo,
        VersionName,
        EffectiveDate,
        Status,
        CreateUserSeq,
        CreateDateTime,
        Remark
    )
    SELECT DISTINCT
        T.CompanySeq,
        T.TemplateSeq,
        1 AS VersionNo,
        N'초기 버전 (마이그레이션)' AS VersionName,
        FORMAT(ISNULL(T.LastDateTime, GETDATE()), 'yyyyMMdd') AS EffectiveDate,
        'A' AS Status,
        ISNULL(T.LastUserSeq, 1) AS CreateUserSeq,
        ISNULL(T.LastDateTime, GETDATE()) AS CreateDateTime,
        N'마이그레이션 자동 생성 - ' + CONVERT(VARCHAR, GETDATE(), 120) AS Remark
    FROM EVDM_TPDPOPTemplate T
    WHERE NOT EXISTS (
        SELECT 1 FROM EVDM_TPDPOPTemplateVersion V
        WHERE V.CompanySeq = T.CompanySeq
          AND V.TemplateSeq = T.TemplateSeq
          AND V.VersionNo = 1
    );

    DECLARE @InsertedVersionCount INT = @@ROWCOUNT;
    PRINT '    버전 레코드 생성 완료: ' + CAST(@InsertedVersionCount AS VARCHAR) + '건'

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    ROLLBACK TRANSACTION;
    PRINT '    오류 발생: ' + ERROR_MESSAGE();
    THROW;
END CATCH
GO

-------------------------------------------------------------------------------
-- 2.2 기존 작업지시(DailyProdPlan)에 버전 번호 설정
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 2.2 기존 작업지시에 버전 번호 설정'

BEGIN TRY
    BEGIN TRANSACTION;

    -- TemplateVersionNo가 NULL인 레코드에 버전 1 설정
    UPDATE EVDM_TPDPOPDailyProdPlan
    SET TemplateVersionNo = 1
    WHERE TemplateVersionNo IS NULL
      AND TemplateSeq IS NOT NULL;

    DECLARE @UpdatedProdPlanCount INT = @@ROWCOUNT;
    PRINT '    작업지시 버전 설정 완료: ' + CAST(@UpdatedProdPlanCount AS VARCHAR) + '건'

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    ROLLBACK TRANSACTION;
    PRINT '    오류 발생: ' + ERROR_MESSAGE();
    THROW;
END CATCH
GO

-------------------------------------------------------------------------------
-- 2.3 TemplateItem의 VersionNo 업데이트 (이미 DEFAULT 1로 설정됨)
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 2.3 TemplateItem 버전 확인'

SELECT
    'EVDM_TPDPOPTemplateItem' AS TableName,
    COUNT(*) AS TotalCount,
    SUM(CASE WHEN VersionNo = 1 THEN 1 ELSE 0 END) AS Version1Count,
    SUM(CASE WHEN VersionNo IS NULL THEN 1 ELSE 0 END) AS NullCount
FROM EVDM_TPDPOPTemplateItem;
GO

-------------------------------------------------------------------------------
-- 2.4 TemplatePlan의 VersionNo 업데이트 (이미 DEFAULT 1로 설정됨)
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 2.4 TemplatePlan 버전 확인'

SELECT
    'EVDM_TPDPOPTemplatePlan' AS TableName,
    COUNT(*) AS TotalCount,
    SUM(CASE WHEN VersionNo = 1 THEN 1 ELSE 0 END) AS Version1Count,
    SUM(CASE WHEN VersionNo IS NULL THEN 1 ELSE 0 END) AS NullCount
FROM EVDM_TPDPOPTemplatePlan;
GO

-------------------------------------------------------------------------------
-- 2.5 데이터 정합성 검증
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 2.5 데이터 정합성 검증'
PRINT ''

-- 검증 1: 템플릿 버전이 없는 템플릿 확인
PRINT '    [검증1] 버전 레코드가 없는 템플릿:'
SELECT
    T.CompanySeq,
    T.TemplateSeq,
    T.TemplateName,
    'Missing Version Record' AS Issue
FROM EVDM_TPDPOPTemplate T
WHERE NOT EXISTS (
    SELECT 1 FROM EVDM_TPDPOPTemplateVersion V
    WHERE V.CompanySeq = T.CompanySeq
      AND V.TemplateSeq = T.TemplateSeq
);

IF @@ROWCOUNT = 0
    PRINT '    → 이상 없음'
GO

-- 검증 2: 버전이 설정되지 않은 작업지시 확인
PRINT ''
PRINT '    [검증2] 버전이 NULL인 작업지시:'
SELECT TOP 10
    PP.CompanySeq,
    PP.ProdPlanSeq,
    PP.TemplateSeq,
    PP.TemplateVersionNo,
    'NULL TemplateVersionNo' AS Issue
FROM EVDM_TPDPOPDailyProdPlan PP
WHERE PP.TemplateVersionNo IS NULL
  AND PP.TemplateSeq IS NOT NULL;

IF @@ROWCOUNT = 0
    PRINT '    → 이상 없음'
GO

-- 검증 3: 템플릿 항목과 버전 매칭 확인
PRINT ''
PRINT '    [검증3] 버전별 템플릿 항목 수:'
SELECT
    TI.CompanySeq,
    TI.TemplateSeq,
    TI.VersionNo,
    COUNT(*) AS ItemCount
FROM EVDM_TPDPOPTemplateItem TI
GROUP BY TI.CompanySeq, TI.TemplateSeq, TI.VersionNo
ORDER BY TI.CompanySeq, TI.TemplateSeq, TI.VersionNo;
GO

-- 검증 4: 작업지시가 참조하는 버전이 존재하는지 확인
PRINT ''
PRINT '    [검증4] 존재하지 않는 버전을 참조하는 작업지시:'
SELECT TOP 10
    PP.CompanySeq,
    PP.ProdPlanSeq,
    PP.TemplateSeq,
    PP.TemplateVersionNo,
    'Version Not Found' AS Issue
FROM EVDM_TPDPOPDailyProdPlan PP
WHERE PP.TemplateVersionNo IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM EVDM_TPDPOPTemplateVersion V
    WHERE V.CompanySeq = PP.CompanySeq
      AND V.TemplateSeq = PP.TemplateSeq
      AND V.VersionNo = PP.TemplateVersionNo
  );

IF @@ROWCOUNT = 0
    PRINT '    → 이상 없음'
GO

-------------------------------------------------------------------------------
-- 2.6 마이그레이션 요약 리포트
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 2.6 마이그레이션 요약 리포트'
PRINT ''

SELECT 'EVDM_TPDPOPTemplateVersion' AS TableName, COUNT(*) AS RecordCount
FROM EVDM_TPDPOPTemplateVersion
UNION ALL
SELECT 'EVDM_TPDPOPTemplateItem (Version 1)', COUNT(*)
FROM EVDM_TPDPOPTemplateItem WHERE VersionNo = 1
UNION ALL
SELECT 'EVDM_TPDPOPTemplatePlan (Version 1)', COUNT(*)
FROM EVDM_TPDPOPTemplatePlan WHERE VersionNo = 1
UNION ALL
SELECT 'EVDM_TPDPOPDailyProdPlan (VersionNo Set)', COUNT(*)
FROM EVDM_TPDPOPDailyProdPlan WHERE TemplateVersionNo IS NOT NULL;
GO

-------------------------------------------------------------------------------
-- 완료 메시지
-------------------------------------------------------------------------------
PRINT ''
PRINT '=== Phase 2 완료 ==='
PRINT 'End Time: ' + CONVERT(VARCHAR, GETDATE(), 120)
PRINT ''
PRINT '완료된 작업:'
PRINT '  - 기존 템플릿의 버전 1 레코드 생성'
PRINT '  - 기존 작업지시에 TemplateVersionNo = 1 설정'
PRINT '  - 데이터 정합성 검증'
PRINT ''
PRINT '>>> 다음 단계: 003_update_stored_procedures.sql 실행'
GO

/*
===============================================================================
POP 공정 템플릿 버전 관리 마이그레이션 스크립트
Phase 3: 저장 프로시저 수정
===============================================================================
실행 순서: 3/4
실행 환경: MS SQL Server
데이터베이스: evdm
작성일: 2026-01-24
===============================================================================
주의사항:
- 002_migrate_existing_data.sql 실행 완료 후 실행
- 기존 SP 백업 후 실행 권장
- 하위 호환성 유지 (ISNULL 사용)
===============================================================================
*/

USE evdm;
GO

PRINT '=== Phase 3: 저장 프로시저 수정 시작 ==='
PRINT 'Start Time: ' + CONVERT(VARCHAR, GETDATE(), 120)
GO

-------------------------------------------------------------------------------
-- 3.1 헬퍼 함수: 현재 활성 버전 조회
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 3.1 헬퍼 함수 생성: fn_GetActiveTemplateVersion'

IF EXISTS (SELECT * FROM sys.objects WHERE name = 'fn_GetActiveTemplateVersion' AND type = 'FN')
    DROP FUNCTION fn_GetActiveTemplateVersion;
GO

CREATE FUNCTION fn_GetActiveTemplateVersion (
    @CompanySeq INT,
    @TemplateSeq INT,
    @ReferenceDate NCHAR(8) = NULL
)
RETURNS INT
AS
BEGIN
    DECLARE @VersionNo INT;

    -- 기준일이 없으면 오늘 날짜 사용
    IF @ReferenceDate IS NULL
        SET @ReferenceDate = FORMAT(GETDATE(), 'yyyyMMdd');

    -- 기준일 이전에 효력 시작된 가장 최신 활성 버전 조회
    SELECT TOP 1 @VersionNo = VersionNo
    FROM EVDM_TPDPOPTemplateVersion
    WHERE CompanySeq = @CompanySeq
      AND TemplateSeq = @TemplateSeq
      AND Status = 'A'
      AND EffectiveDate <= @ReferenceDate
    ORDER BY VersionNo DESC;

    -- 없으면 버전 1 반환 (하위 호환)
    RETURN ISNULL(@VersionNo, 1);
END
GO

PRINT '    함수 생성 완료: fn_GetActiveTemplateVersion'
GO

-------------------------------------------------------------------------------
-- 3.2 헬퍼 SP: 새 버전 생성
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 3.2 헬퍼 SP 생성: sp_CreateTemplateVersion'

IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'sp_CreateTemplateVersion')
    DROP PROCEDURE sp_CreateTemplateVersion;
GO

CREATE PROCEDURE sp_CreateTemplateVersion
    @CompanySeq INT,
    @TemplateSeq INT,
    @VersionName NVARCHAR(100) = NULL,
    @EffectiveDate NCHAR(8) = NULL,
    @CreateUserSeq INT,
    @Remark NVARCHAR(500) = NULL,
    @NewVersionNo INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        -- 기본값 설정
        IF @EffectiveDate IS NULL
            SET @EffectiveDate = FORMAT(GETDATE(), 'yyyyMMdd');

        -- 새 버전 번호 계산
        SELECT @NewVersionNo = ISNULL(MAX(VersionNo), 0) + 1
        FROM EVDM_TPDPOPTemplateVersion
        WHERE CompanySeq = @CompanySeq
          AND TemplateSeq = @TemplateSeq;

        -- 버전명 기본값
        IF @VersionName IS NULL
            SET @VersionName = N'버전 ' + CAST(@NewVersionNo AS NVARCHAR);

        -- 버전 레코드 생성
        INSERT INTO EVDM_TPDPOPTemplateVersion (
            CompanySeq, TemplateSeq, VersionNo, VersionName,
            EffectiveDate, Status, CreateUserSeq, CreateDateTime, Remark
        ) VALUES (
            @CompanySeq, @TemplateSeq, @NewVersionNo, @VersionName,
            @EffectiveDate, 'D', @CreateUserSeq, GETDATE(), @Remark
        );

        -- 이전 버전의 템플릿 항목 복사
        DECLARE @PrevVersionNo INT = @NewVersionNo - 1;

        IF @PrevVersionNo >= 1
        BEGIN
            INSERT INTO EVDM_TPDPOPTemplateItem (
                CompanySeq, TemplateSeq, VersionNo, Serl,
                ProcTypeSeq, ProcNo, IsLastProc, ToProcNo,
                LastUserSeq, LastDateTime
            )
            SELECT
                CompanySeq, TemplateSeq, @NewVersionNo, Serl,
                ProcTypeSeq, ProcNo, IsLastProc, ToProcNo,
                @CreateUserSeq, GETDATE()
            FROM EVDM_TPDPOPTemplateItem
            WHERE CompanySeq = @CompanySeq
              AND TemplateSeq = @TemplateSeq
              AND VersionNo = @PrevVersionNo;
        END

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END
GO

PRINT '    SP 생성 완료: sp_CreateTemplateVersion'
GO

-------------------------------------------------------------------------------
-- 3.3 헬퍼 SP: 버전 활성화
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 3.3 헬퍼 SP 생성: sp_ActivateTemplateVersion'

IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'sp_ActivateTemplateVersion')
    DROP PROCEDURE sp_ActivateTemplateVersion;
GO

CREATE PROCEDURE sp_ActivateTemplateVersion
    @CompanySeq INT,
    @TemplateSeq INT,
    @VersionNo INT,
    @ApproveUserSeq INT
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        -- 해당 버전을 활성화
        UPDATE EVDM_TPDPOPTemplateVersion
        SET Status = 'A',
            ApproveUserSeq = @ApproveUserSeq,
            ApproveDateTime = GETDATE()
        WHERE CompanySeq = @CompanySeq
          AND TemplateSeq = @TemplateSeq
          AND VersionNo = @VersionNo;

        -- 선택적: 이전 버전 비활성화 (동시에 여러 버전 활성 허용 시 생략)
        -- UPDATE EVDM_TPDPOPTemplateVersion
        -- SET Status = 'I'
        -- WHERE CompanySeq = @CompanySeq
        --   AND TemplateSeq = @TemplateSeq
        --   AND VersionNo < @VersionNo
        --   AND Status = 'A';

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END
GO

PRINT '    SP 생성 완료: sp_ActivateTemplateVersion'
GO

-------------------------------------------------------------------------------
-- 3.4 뷰 생성: 버전 고려한 템플릿 항목 조회
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 3.4 뷰 생성: vw_TPDPOPTemplateItemWithVersion'

IF EXISTS (SELECT * FROM sys.views WHERE name = 'vw_TPDPOPTemplateItemWithVersion')
    DROP VIEW vw_TPDPOPTemplateItemWithVersion;
GO

CREATE VIEW vw_TPDPOPTemplateItemWithVersion
AS
SELECT
    TI.CompanySeq,
    TI.TemplateSeq,
    TI.VersionNo,
    TI.Serl,
    TI.ProcTypeSeq,
    TI.ProcNo,
    TI.IsLastProc,
    TI.ToProcNo,
    TI.LastUserSeq,
    TI.LastDateTime,
    TV.VersionName,
    TV.EffectiveDate,
    TV.Status AS VersionStatus,
    PT.ProcTypeName
FROM EVDM_TPDPOPTemplateItem TI
JOIN EVDM_TPDPOPTemplateVersion TV
    ON TI.CompanySeq = TV.CompanySeq
    AND TI.TemplateSeq = TV.TemplateSeq
    AND TI.VersionNo = TV.VersionNo
LEFT JOIN EVDM_TPDPOPProcType PT
    ON TI.CompanySeq = PT.CompanySeq
    AND TI.ProcTypeSeq = PT.ProcTypeSeq;
GO

PRINT '    뷰 생성 완료: vw_TPDPOPTemplateItemWithVersion'
GO

-------------------------------------------------------------------------------
-- 3.5 예시: 기존 SP 수정 패턴 (실제 SP 구조에 맞게 조정 필요)
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 3.5 SP 수정 가이드 (evdm_TPDPOPLiveWorkStatusQuery)'
PRINT ''
PRINT '    기존 SP의 JOIN 조건을 다음과 같이 수정해야 합니다:'
PRINT ''
PRINT '    [수정 전]'
PRINT '    JOIN EVDM_TPDPOPTemplateItem AS TI'
PRINT '        ON POP.CompanySeq = TI.CompanySeq'
PRINT '        AND POP.TemplateSeq = TI.TemplateSeq'
PRINT '        AND POP.TemplatProcNo = TI.ProcNo'
PRINT ''
PRINT '    [수정 후]'
PRINT '    JOIN EVDM_TPDPOPTemplateItem AS TI'
PRINT '        ON POP.CompanySeq = TI.CompanySeq'
PRINT '        AND POP.TemplateSeq = TI.TemplateSeq'
PRINT '        AND ISNULL(POP.TemplateVersionNo, 1) = TI.VersionNo  -- 버전 조건 추가'
PRINT '        AND POP.TemplatProcNo = TI.ProcNo'
PRINT ''
PRINT '    참고: ISNULL(POP.TemplateVersionNo, 1)은 하위 호환성을 위한 것입니다.'
PRINT '          마이그레이션 완료 후 NULL이 없다면 ISNULL 제거 가능합니다.'
GO

-------------------------------------------------------------------------------
-- 3.6 SP 수정: evdm_GetProcessTemplateItems (예시)
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 3.6 SP 생성: evdm_GetProcessTemplateItems (버전 지원)'

IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'evdm_GetProcessTemplateItems')
    DROP PROCEDURE evdm_GetProcessTemplateItems;
GO

CREATE PROCEDURE evdm_GetProcessTemplateItems
    @CompanySeq INT,
    @TemplateSeq INT,
    @VersionNo INT = NULL  -- NULL이면 최신 활성 버전
AS
BEGIN
    SET NOCOUNT ON;

    -- 버전 번호가 지정되지 않으면 현재 활성 버전 사용
    IF @VersionNo IS NULL
        SET @VersionNo = dbo.fn_GetActiveTemplateVersion(@CompanySeq, @TemplateSeq, NULL);

    SELECT
        TI.CompanySeq,
        TI.TemplateSeq,
        TI.VersionNo,
        TI.Serl,
        TI.ProcTypeSeq,
        PT.ProcTypeName,
        TI.ProcNo,
        TI.IsLastProc,
        TI.ToProcNo,
        TV.VersionName,
        TV.EffectiveDate
    FROM EVDM_TPDPOPTemplateItem TI
    JOIN EVDM_TPDPOPTemplateVersion TV
        ON TI.CompanySeq = TV.CompanySeq
        AND TI.TemplateSeq = TV.TemplateSeq
        AND TI.VersionNo = TV.VersionNo
    LEFT JOIN EVDM_TPDPOPProcType PT
        ON TI.CompanySeq = PT.CompanySeq
        AND TI.ProcTypeSeq = PT.ProcTypeSeq
    WHERE TI.CompanySeq = @CompanySeq
      AND TI.TemplateSeq = @TemplateSeq
      AND TI.VersionNo = @VersionNo
    ORDER BY TI.ProcNo;
END
GO

PRINT '    SP 생성 완료: evdm_GetProcessTemplateItems'
GO

-------------------------------------------------------------------------------
-- 3.7 SP 수정: evdm_GetTemplateVersionHistory (버전 이력 조회)
-------------------------------------------------------------------------------
PRINT ''
PRINT '>>> 3.7 SP 생성: evdm_GetTemplateVersionHistory'

IF EXISTS (SELECT * FROM sys.procedures WHERE name = 'evdm_GetTemplateVersionHistory')
    DROP PROCEDURE evdm_GetTemplateVersionHistory;
GO

CREATE PROCEDURE evdm_GetTemplateVersionHistory
    @CompanySeq INT,
    @TemplateSeq INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        TV.VersionNo,
        TV.VersionName,
        TV.EffectiveDate,
        TV.Status,
        CASE TV.Status
            WHEN 'A' THEN N'활성'
            WHEN 'I' THEN N'비활성'
            WHEN 'D' THEN N'초안'
        END AS StatusName,
        TV.CreateUserSeq,
        TV.CreateDateTime,
        TV.ApproveUserSeq,
        TV.ApproveDateTime,
        TV.Remark,
        (SELECT COUNT(*) FROM EVDM_TPDPOPTemplateItem TI
         WHERE TI.CompanySeq = TV.CompanySeq
           AND TI.TemplateSeq = TV.TemplateSeq
           AND TI.VersionNo = TV.VersionNo) AS ItemCount,
        (SELECT COUNT(*) FROM EVDM_TPDPOPDailyProdPlan PP
         WHERE PP.CompanySeq = TV.CompanySeq
           AND PP.TemplateSeq = TV.TemplateSeq
           AND PP.TemplateVersionNo = TV.VersionNo) AS UsedInProdPlanCount
    FROM EVDM_TPDPOPTemplateVersion TV
    WHERE TV.CompanySeq = @CompanySeq
      AND TV.TemplateSeq = @TemplateSeq
    ORDER BY TV.VersionNo DESC;
END
GO

PRINT '    SP 생성 완료: evdm_GetTemplateVersionHistory'
GO

-------------------------------------------------------------------------------
-- 완료 메시지
-------------------------------------------------------------------------------
PRINT ''
PRINT '=== Phase 3 완료 ==='
PRINT 'End Time: ' + CONVERT(VARCHAR, GETDATE(), 120)
PRINT ''
PRINT '생성된 객체:'
PRINT '  [함수]'
PRINT '    - fn_GetActiveTemplateVersion'
PRINT ''
PRINT '  [저장 프로시저]'
PRINT '    - sp_CreateTemplateVersion'
PRINT '    - sp_ActivateTemplateVersion'
PRINT '    - evdm_GetProcessTemplateItems'
PRINT '    - evdm_GetTemplateVersionHistory'
PRINT ''
PRINT '  [뷰]'
PRINT '    - vw_TPDPOPTemplateItemWithVersion'
PRINT ''
PRINT '>>> 다음 단계:'
PRINT '    1. 기존 SP들의 JOIN 조건에 버전 조건 추가'
PRINT '    2. 004_rollback_script.sql 백업용으로 보관'
PRINT ''
PRINT '주의: 기존 SP (evdm_TPDPOPLiveWorkStatusQuery 등)는'
PRINT '      실제 SP 코드를 확인 후 수동으로 수정해야 합니다.'
GO

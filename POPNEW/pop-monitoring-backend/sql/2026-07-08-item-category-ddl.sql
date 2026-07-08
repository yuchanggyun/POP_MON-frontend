-- 품목 카테고리 마스터/매핑/Log (설계: docs/superpowers/specs/2026-07-07-item-category-whstock-design.md §2)
-- 대상: 172.18.100.206 evdm. 재실행 안전(IF OBJECT_ID 가드).
IF OBJECT_ID('EVDM_TDAItemCategory') IS NULL
BEGIN
    CREATE TABLE EVDM_TDAItemCategory (
        CompanySeq   INT           NOT NULL CONSTRAINT DF_EVDM_TDAItemCategory_Company DEFAULT 1,
        CategorySeq  INT           NOT NULL,
        CategoryCode NVARCHAR(20)  NOT NULL,
        StockPolicy  NVARCHAR(100) NULL,
        RiskLevel    NVARCHAR(50)  NULL,
        LifeCycle    NVARCHAR(50)  NULL,
        ExampleAT    NVARCHAR(200) NULL,
        ExampleDR    NVARCHAR(200) NULL,
        ExampleCP    NVARCHAR(200) NULL,
        Remark       NVARCHAR(500) NULL,
        SortSeq      INT           NOT NULL CONSTRAINT DF_EVDM_TDAItemCategory_Sort DEFAULT 0,
        IsUse        NCHAR(1)      NOT NULL CONSTRAINT DF_EVDM_TDAItemCategory_IsUse DEFAULT '1',
        LastUserSeq  INT           NOT NULL,
        LastDateTime DATETIME      NOT NULL CONSTRAINT DF_EVDM_TDAItemCategory_LastDT DEFAULT GETDATE(),
        CONSTRAINT PK_EVDM_TDAItemCategory PRIMARY KEY (CompanySeq, CategorySeq),
        CONSTRAINT UQ_EVDM_TDAItemCategory_Code UNIQUE (CompanySeq, CategoryCode)
    )
END
GO
IF OBJECT_ID('EVDM_TDAItemCategoryItem') IS NULL
BEGIN
    CREATE TABLE EVDM_TDAItemCategoryItem (
        CompanySeq   INT           NOT NULL CONSTRAINT DF_EVDM_TDAItemCategoryItem_Company DEFAULT 1,
        ItemSeq      INT           NOT NULL,
        CategorySeq  INT           NOT NULL,
        Remark       NVARCHAR(200) NULL,
        LastUserSeq  INT           NOT NULL,
        LastDateTime DATETIME      NOT NULL CONSTRAINT DF_EVDM_TDAItemCategoryItem_LastDT DEFAULT GETDATE(),
        CONSTRAINT PK_EVDM_TDAItemCategoryItem PRIMARY KEY (CompanySeq, ItemSeq)
    )
    CREATE INDEX IX_EVDM_TDAItemCategoryItem_Cat ON EVDM_TDAItemCategoryItem (CompanySeq, CategorySeq)
END
GO
IF OBJECT_ID('EVDM_TDAItemCategoryLog') IS NULL
BEGIN
    CREATE TABLE EVDM_TDAItemCategoryLog (
        LogSeq       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EVDM_TDAItemCategoryLog PRIMARY KEY,
        WorkingTag   NCHAR(1)      NOT NULL, -- A/U/D
        LogUserSeq   INT           NOT NULL,
        LogDateTime  DATETIME      NOT NULL CONSTRAINT DF_EVDM_TDAItemCategoryLog_DT DEFAULT GETDATE(),
        CompanySeq   INT           NULL,
        CategorySeq  INT           NULL,
        CategoryCode NVARCHAR(20)  NULL,
        StockPolicy  NVARCHAR(100) NULL,
        RiskLevel    NVARCHAR(50)  NULL,
        LifeCycle    NVARCHAR(50)  NULL,
        ExampleAT    NVARCHAR(200) NULL,
        ExampleDR    NVARCHAR(200) NULL,
        ExampleCP    NVARCHAR(200) NULL,
        Remark       NVARCHAR(500) NULL,
        SortSeq      INT           NULL,
        IsUse        NCHAR(1)      NULL
    )
END
GO
IF OBJECT_ID('EVDM_TDAItemCategoryItemLog') IS NULL
BEGIN
    CREATE TABLE EVDM_TDAItemCategoryItemLog (
        LogSeq       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EVDM_TDAItemCategoryItemLog PRIMARY KEY,
        WorkingTag   NCHAR(1)      NOT NULL,
        LogUserSeq   INT           NOT NULL,
        LogDateTime  DATETIME      NOT NULL CONSTRAINT DF_EVDM_TDAItemCategoryItemLog_DT DEFAULT GETDATE(),
        CompanySeq   INT           NULL,
        ItemSeq      INT           NULL,
        CategorySeq  INT           NULL,
        Remark       NVARCHAR(200) NULL
    )
END
GO

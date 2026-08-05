-- WMS Phase 1a M1 — EVDM_TWMS* 5테이블. add-only, 기존 객체 무변경.
-- 원복: ddl_m1_rollback.sql (쌍으로 유지)
IF OBJECT_ID('dbo.EVDM_TWMSLocation','U') IS NULL
BEGIN
CREATE TABLE dbo.EVDM_TWMSLocation (
  LocationSeq  int IDENTITY(1,1) NOT NULL CONSTRAINT PK_EVDM_TWMSLocation PRIMARY KEY,
  CompanySeq   int NOT NULL CONSTRAINT DF_TWMSLoc_Company DEFAULT 1,
  WHSeq        int NOT NULL,
  Zone         nvarchar(10) NOT NULL,
  Rack         nvarchar(10) NOT NULL,        -- 렉 2자리 승계 예: '16', '02'
  Cell         nvarchar(10) NOT NULL CONSTRAINT DF_TWMSLoc_Cell DEFAULT '',  -- 열+위치 예: 'A4', 'B01'
  LevelNo      nvarchar(10) NOT NULL CONSTRAINT DF_TWMSLoc_Level DEFAULT '0', -- 단. 생략형 존은 '0'
  LocationCode nvarchar(50) NOT NULL,        -- 조립값 예: '782-A-16A4-1'
  LocationType int NOT NULL CONSTRAINT DF_TWMSLoc_Type DEFAULT 1,   -- 1보관/2피킹/3불량/4STAGE
  Status       int NOT NULL CONSTRAINT DF_TWMSLoc_Status DEFAULT 0, -- 0초안/1확정/9폐기
  SortOrder    int NOT NULL CONSTRAINT DF_TWMSLoc_Sort DEFAULT 0,   -- 렉 물리 순서(M0 채록)
  IsUse        nchar(1) NOT NULL CONSTRAINT DF_TWMSLoc_IsUse DEFAULT '1',
  LastUserSeq  int NOT NULL,
  LastDateTime datetime NOT NULL CONSTRAINT DF_TWMSLoc_LDT DEFAULT GETDATE()
);
CREATE UNIQUE INDEX UX_TWMSLoc_Code ON dbo.EVDM_TWMSLocation(LocationCode);
CREATE INDEX IX_TWMSLoc_WH ON dbo.EVDM_TWMSLocation(CompanySeq, WHSeq, Status);
END

IF OBJECT_ID('dbo.EVDM_TWMSStock','U') IS NULL
BEGIN
CREATE TABLE dbo.EVDM_TWMSStock (
  StockSeq     int IDENTITY(1,1) NOT NULL CONSTRAINT PK_EVDM_TWMSStock PRIMARY KEY,
  CompanySeq   int NOT NULL CONSTRAINT DF_TWMSStk_Company DEFAULT 1,
  LocationSeq  int NOT NULL,
  ItemSeq      int NOT NULL,
  LotNo        nvarchar(30) NOT NULL CONSTRAINT DF_TWMSStk_Lot DEFAULT '',    -- NULL 대신 '' (UNIQUE 안정)
  SerialNo     nvarchar(30) NOT NULL CONSTRAINT DF_TWMSStk_Ser DEFAULT '',
  Qty          decimal(19,5) NOT NULL CONSTRAINT DF_TWMSStk_Qty DEFAULT 0,
  LastDateTime datetime NOT NULL CONSTRAINT DF_TWMSStk_LDT DEFAULT GETDATE()
);
CREATE UNIQUE INDEX UX_TWMSStk_Key ON dbo.EVDM_TWMSStock(LocationSeq, ItemSeq, LotNo, SerialNo);
CREATE INDEX IX_TWMSStk_Item ON dbo.EVDM_TWMSStock(ItemSeq) INCLUDE (LocationSeq, Qty);
END

IF OBJECT_ID('dbo.EVDM_TWMSTrans','U') IS NULL
BEGIN
CREATE TABLE dbo.EVDM_TWMSTrans (
  TransSeq        bigint IDENTITY(1,1) NOT NULL CONSTRAINT PK_EVDM_TWMSTrans PRIMARY KEY,
  CompanySeq      int NOT NULL CONSTRAINT DF_TWMSTr_Company DEFAULT 1,
  TransType       nvarchar(20) NOT NULL,  -- PUTAWAY/MOVE/PICK/COUNT_ADJ/EXCEPTION
  FromLocationSeq int NULL,
  ToLocationSeq   int NULL,
  ItemSeq         int NOT NULL,
  LotNo           nvarchar(30) NOT NULL CONSTRAINT DF_TWMSTr_Lot DEFAULT '',
  SerialNo        nvarchar(30) NOT NULL CONSTRAINT DF_TWMSTr_Ser DEFAULT '',
  Qty             decimal(19,5) NOT NULL,
  WorkDate        date NOT NULL,          -- 실제 작업일(스펙 v1.2)
  EntryUser       int NOT NULL,           -- 서버 세션 주입
  EntryTime       datetime NOT NULL CONSTRAINT DF_TWMSTr_ET DEFAULT GETDATE(), -- 서버 시각
  DeviceInfo      nvarchar(200) NULL,
  Reason          nvarchar(500) NULL,     -- 정정·EXCEPTION·소급 사유
  ClientReqId     nvarchar(36) NOT NULL,  -- 멱등키
  RefTransSeq     bigint NULL,            -- 정정 → 원거래
  ErpInOutSeq     bigint NULL,            -- Phase 2
  CountPlanSeq    int NULL
);
CREATE UNIQUE INDEX UX_TWMSTr_Req ON dbo.EVDM_TWMSTrans(ClientReqId);
CREATE INDEX IX_TWMSTr_Item ON dbo.EVDM_TWMSTrans(ItemSeq, WorkDate);
CREATE INDEX IX_TWMSTr_From ON dbo.EVDM_TWMSTrans(FromLocationSeq) WHERE FromLocationSeq IS NOT NULL;
CREATE INDEX IX_TWMSTr_To   ON dbo.EVDM_TWMSTrans(ToLocationSeq) WHERE ToLocationSeq IS NOT NULL;
END

IF OBJECT_ID('dbo.EVDM_TWMSCount','U') IS NULL
BEGIN
CREATE TABLE dbo.EVDM_TWMSCount (
  CountSeq     int IDENTITY(1,1) NOT NULL CONSTRAINT PK_EVDM_TWMSCount PRIMARY KEY,
  CompanySeq   int NOT NULL CONSTRAINT DF_TWMSCnt_Company DEFAULT 1,
  WHSeq        int NOT NULL,
  PlanDate     date NOT NULL,
  Status       int NOT NULL CONSTRAINT DF_TWMSCnt_Status DEFAULT 0, -- 0계획/1진행(동결)/2차이확인/3승인/9취소
  ApproveUser  int NULL,
  ApproveTime  datetime NULL,
  Remark       nvarchar(500) NULL,
  LastUserSeq  int NOT NULL,
  LastDateTime datetime NOT NULL CONSTRAINT DF_TWMSCnt_LDT DEFAULT GETDATE()
);
END

IF OBJECT_ID('dbo.EVDM_TWMSCountItem','U') IS NULL
BEGIN
CREATE TABLE dbo.EVDM_TWMSCountItem (
  CountSeq     int NOT NULL,
  LocationSeq  int NOT NULL,
  ItemSeq      int NOT NULL,
  LotNo        nvarchar(30) NOT NULL CONSTRAINT DF_TWMSCntI_Lot DEFAULT '',
  SerialNo     nvarchar(30) NOT NULL CONSTRAINT DF_TWMSCntI_Ser DEFAULT '',
  BookQty      decimal(19,5) NOT NULL,      -- 계획 시점 스냅샷
  CountQty     decimal(19,5) NULL,          -- 실사 입력
  Status       int NOT NULL CONSTRAINT DF_TWMSCntI_Status DEFAULT 0, -- 0대기/1입력/2재실사/3반영
  CountUser    int NULL,
  CountTime    datetime NULL,
  CONSTRAINT PK_EVDM_TWMSCountItem PRIMARY KEY (CountSeq, LocationSeq, ItemSeq, LotNo, SerialNo)
);
END

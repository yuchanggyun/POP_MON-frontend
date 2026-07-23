-- sql/EVDM_WebMonitorEvent.sql — POPNEW 웹 모니터 이벤트 로그 (.206 EVDM)
-- 실행: node scripts/run-sql.js sql/EVDM_WebMonitorEvent.sql  (사용자 승인 게이트)
-- ERP 코어 무관 — EVDM 신규 테이블. IF NOT EXISTS 가드로 재실행 안전.
IF OBJECT_ID('dbo.EVDM_WebMonitorEvent','U') IS NULL
BEGIN
  CREATE TABLE dbo.EVDM_WebMonitorEvent (
    EventSeq   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EVDM_WebMonitorEvent PRIMARY KEY,
    EventType  NCHAR(3)       NOT NULL,          -- 'REQ' | 'ERR'
    Method     NVARCHAR(10)   NOT NULL,
    Path       NVARCHAR(500)  NOT NULL,
    Route      NVARCHAR(300)  NOT NULL,
    StatusCode INT            NOT NULL,
    LatencyMs  INT            NOT NULL CONSTRAINT DF_WebMonitor_Latency DEFAULT (0),
    ErrCode    NVARCHAR(100)  NULL,
    ErrMessage NVARCHAR(2000) NULL,
    RequestId  NVARCHAR(64)   NULL,
    CreatedAt  DATETIME       NOT NULL CONSTRAINT DF_WebMonitor_CreatedAt DEFAULT (GETUTCDATE())  -- UTC (insertBatch도 GETUTCDATE 명시). 조회는 .toISOString() UTC와 일치.
  );
  CREATE INDEX IX_WebMonitor_CreatedAt ON dbo.EVDM_WebMonitorEvent (CreatedAt);
  CREATE INDEX IX_WebMonitor_Route     ON dbo.EVDM_WebMonitorEvent (Route, CreatedAt);
END

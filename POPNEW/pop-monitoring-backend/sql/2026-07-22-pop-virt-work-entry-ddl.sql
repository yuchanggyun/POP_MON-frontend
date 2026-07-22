-- POP 가상 작업지시 실적등록 — 섀도 테이블 4종 (2026-07-22)
-- 스펙: KSYSTEM_AGENT docs/superpowers/specs/2026-07-21-pop-virt-work-entry-design.md §2
-- ⚠ .206 운영 EVDM DB 대상. 사용자 직접 실행(승인 게이트). 실테이블 무변경.

CREATE TABLE EVDM_TPDPOPVirtWorkOrder (
    CompanySeq        int          NOT NULL,
    VirtOrderSeq      int          IDENTITY(1,1) NOT NULL,
    VirtOrderNo       nvarchar(20) NOT NULL,
    FactUnit          int          NOT NULL,
    ModelSeq          int          NOT NULL,
    SerialNo          nvarchar(50) NULL,
    ItemSeq           int          NULL,
    TemplateSeq       int          NOT NULL,
    PlannedQty        decimal(19,5) NULL,
    SrtDate           nchar(8)     NULL,
    EndDate           nchar(8)     NULL,
    Status            int          NOT NULL CONSTRAINT DF_VirtWO_Status DEFAULT 1, -- 1 OPEN/2 MAPPED/3 CANCELED
    MappedProdPlanSeq int          NULL,
    MappedPoPProcSeq  int          NULL,
    MappedDateTime    datetime     NULL,
    MappedUserSeq     int          NULL,
    Remark            nvarchar(200) NULL,
    LastUserSeq       int          NULL,
    LastDateTime      datetime     NULL CONSTRAINT DF_VirtWO_LastDT DEFAULT GETDATE(),
    CONSTRAINT TPKEVDM_TPDPOPVirtWorkOrder PRIMARY KEY (CompanySeq, VirtOrderSeq),
    CONSTRAINT UQ_VirtWO_No UNIQUE (VirtOrderNo)
);

CREATE TABLE EVDM_TPDPOPVirtPlanProc (
    CompanySeq       int          NOT NULL,
    VirtOrderSeq     int          NOT NULL,
    VirtProcSerl     int          NOT NULL,
    TemplateSeq      int          NOT NULL,
    TemplatProcNo    nvarchar(50) NULL,
    ProcTypeSeq      int          NULL,
    ProcTypeProcNo   nvarchar(50) NULL,
    ProcSeq          int          NULL,
    ProcLocSeq       int          NULL,
    SrtDate          nchar(8)     NULL,
    SrtTime          nchar(6)     NULL,
    EndDate          nchar(8)     NULL,
    EndTime          nchar(6)     NULL,
    LastUserSeq      int          NULL,
    LastDateTime     datetime     NULL CONSTRAINT DF_VirtPP_LastDT DEFAULT GETDATE(),
    CONSTRAINT TPKEVDM_TPDPOPVirtPlanProc PRIMARY KEY (CompanySeq, VirtOrderSeq, VirtProcSerl)
);

CREATE TABLE EVDM_TPDPOPVirtDailyWork (
    CompanySeq        int          NOT NULL,
    VirtWorkSeq       int          IDENTITY(1,1) NOT NULL,
    VirtOrderSeq      int          NOT NULL,
    FactUnit          int          NOT NULL,
    ProcTypeSeq       int          NOT NULL,
    ProcSeq           int          NOT NULL,
    WorkType          int          NULL,
    WorkOutName       nvarchar(100) NULL,
    WorkingSTDate     nvarchar(8)  NULL,
    WorkingSTTime     nvarchar(6)  NULL,
    WorkingENDDate    nvarchar(8)  NULL,
    WorkingENDTime    nvarchar(6)  NULL,
    ToTWorkTime       nvarchar(20) NULL,
    ToTWorkerCNT      int          NULL,
    WorkStatus        int          NULL,
    EndYN             nchar(1)     NULL,
    StopType          int          NULL,
    TransferredWorkSeq int         NULL, -- 이관 후 실 WorkSeq (매핑 추적·재이관 방지)
    LastUserSeq       int          NULL,
    LastDateTime      datetime     NULL CONSTRAINT DF_VirtDW_LastDT DEFAULT GETDATE(),
    CONSTRAINT TPKEVDM_TPDPOPVirtDailyWork PRIMARY KEY (CompanySeq, VirtWorkSeq)
);
CREATE INDEX IX_VirtDailyWork_Order ON EVDM_TPDPOPVirtDailyWork (CompanySeq, VirtOrderSeq, ProcTypeSeq, ProcSeq);

CREATE TABLE EVDM_TPDPOPVirtDailyWorker (
    CompanySeq       int          NOT NULL,
    VirtWorkSeq      int          NOT NULL,
    WorkSerl         int          NOT NULL,
    EmpSeq           int          NOT NULL,
    EmpSerl          int          NOT NULL,
    DeptSeq          int          NULL,
    WorkingDate      nchar(8)     NULL,
    WorkingHourFr    nchar(4)     NULL,
    WorkingHourTo    nchar(4)     NULL,
    TotalWorkingHour nchar(10)    NULL,
    WorkingIssue     nvarchar(200) NULL,
    WorkStatus       int          NULL,
    ActualQty        decimal(19,5) NULL,
    ProcErrorYN      nchar(1)     NULL,
    Remark           nvarchar(200) NULL,
    PgmSeq           int          NULL,
    LastUserSeq      int          NULL,
    LastDateTime     datetime     NULL CONSTRAINT DF_VirtDWk_LastDT DEFAULT GETDATE(),
    CONSTRAINT TPKEVDM_TPDPOPVirtDailyWorker PRIMARY KEY (CompanySeq, VirtWorkSeq, WorkSerl, EmpSeq, EmpSerl)
);

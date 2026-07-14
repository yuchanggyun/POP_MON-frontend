-- EVDM_TPDOSPWorkLog 에 업체 식별자 CustSeq 추가 (외주업체 데이터 격리 기준). 멱등.
IF COL_LENGTH('dbo.EVDM_TPDOSPWorkLog', 'CustSeq') IS NULL
    ALTER TABLE dbo.EVDM_TPDOSPWorkLog ADD CustSeq INT NULL;

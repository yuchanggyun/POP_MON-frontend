export interface MonitoringUnitProcessStatusDbDto {
  Gubun: string;
  CurrentLeadTimeDays: number | null;
  WaitingDays: number | null;
  CHK: number;
  ProdPlanSeq: number;
  ProdPlanNo: string;
  TemplateSeq: number;
  TemplatProcNo: string | null;
  ProcTypeSeq: number | null;
  ProcTypeName: string | null;
  ToProcTypeSeq: number | null;
  ToProcTypeName: string | null;
  CurProcCompleteDate: string;
  IsCurProcCompletedYn: string | null;
  IsWaitingYn: string;
  ModelSerialList: string | null;
  StartDT: Date | null;
  EndDT: Date | null;
  WorkerCount: number | null;
  TotalWorkHour: number | null;
}

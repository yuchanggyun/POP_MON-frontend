type ProcIndex =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19;

type ProcKey = `PROC_${ProcIndex}`;

export type MonitoringProcColumnRowDbDto = Partial<
  Record<ProcKey, string | null>
>;

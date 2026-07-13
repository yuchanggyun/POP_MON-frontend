export interface MetaCrudQueryDef {
  sp: string;
  serviceSeq?: number;
  /** 조회별 봉투 데이터블록명 (미지정 시 reg.dataBlock → 'DataBlock1' 폴백) */
  dataBlock?: string;
}

export interface MetaCrudWriteStep {
  sp: string;
  /** K-WF ParametersType 재현: 146001=원본입력(original), 146002=직전출력(previous) */
  input: 'original' | 'previous';
  serviceSeq?: number;
}

export interface MetaCrudRegistry {
  screenKey: string;
  pgmSeq: number;
  /** _SCAOpenXmlToTemp 스키마 서비스 (화면의 데이터 서비스 Seq) */
  defaultServiceSeq: number;
  queries: Record<string, MetaCrudQueryDef>;
  chains: Record<string, readonly MetaCrudWriteStep[]>;
  writeGateEnvKey: string;
  /** SP 봉투 데이터블록명 (기본 'DataBlock1'). 화면2 등 DataBlock2 SP는 명시. */
  dataBlock?: string;
  /** 쓰기 체인별 봉투 데이터블록명 (미지정 시 reg.dataBlock → 'DataBlock1' 폴백). 화면3 디테일=DataBlock2. */
  chainDataBlocks?: Record<string, string>;
}

export function spWhitelist(reg: MetaCrudRegistry): Set<string> {
  return new Set<string>([
    ...Object.values(reg.queries).map((q) => q.sp),
    ...Object.values(reg.chains).flatMap((c) => c.map((s) => s.sp)),
  ]);
}

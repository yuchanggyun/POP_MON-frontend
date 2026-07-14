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

/** 파이프라인 체인 페이로드 출처: 원본 배열('master'|'detail') | 직전 체인 출력행 투영 */
export type PipelineSource =
  | 'master'
  | 'detail'
  | { fromChainOutput: string; project: string[] };

/**
 * 선언형 ORDERED N-체인 저장의 한 체인 (스펙 §4.1).
 * runPipeline이 배열 순서대로 실행하며 keyBag으로 전방 키스레딩.
 */
export interface PipelineChain {
  /** keyBag 키 + reg.chains[key] 매핑 */
  key: string;
  /** 페이로드 출처: 원본 배열 | 직전 체인 출력행 투영 */
  source: PipelineSource;
  /** 봉투 데이터블록명 (chainDataBlocks와 동일 의미) */
  dataBlock: string;
  /** keyBag[from].scalar[field] 스칼라 → 각 페이로드 행에 type대로 스탬프 */
  injectKeys?: { field: string; from: string; type: 'int' | 'string' }[];
  /** 실행 후 출력행(WorkingTag='A' && Number(field)>0 첫 행)에서 스칼라 키 캡처 → keyBag[key].scalar */
  exportKey?: { field: string; scope: 'scalar' };
  /** 실행 후 전 출력행 캡처 → keyBag[key].rows */
  exportRows?: boolean;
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
  /** 선언형 ORDERED N-체인 저장 (미지정 시 chains/chainDataBlocks 폴백). 화면4 3-체인 2단계 키스레딩. */
  chainPipeline?: PipelineChain[];
}

export function spWhitelist(reg: MetaCrudRegistry): Set<string> {
  return new Set<string>([
    ...Object.values(reg.queries).map((q) => q.sp),
    ...Object.values(reg.chains).flatMap((c) => c.map((s) => s.sp)),
  ]);
}

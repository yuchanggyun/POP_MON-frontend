export interface MetaCrudQueryDef {
  sp: string;
  serviceSeq?: number;
  /** 조회별 봉투 데이터블록명 (미지정 시 reg.dataBlock → 'DataBlock1' 폴백) */
  dataBlock?: string;
  /**
   * SP에 넘길 `@WorkingTag` (미지정 시 `'Q'`).
   *
   * ★ **일부 조회 SP는 `@WorkingTag`로 결과셋 자체가 갈린다** (QA R04 C-1, 2026-07-29 실측).
   *   `_SPDBOMDeptAuthorityQuery`는 `IF @WorkingTag='D' GOTO … 'I' … 'G' …` 뒤에
   *   **기본 분기 없이 `RETURN`** 한다. `'Q'`를 보내면 어느 라벨도 타지 않아
   *   결과셋이 아예 없고 **항상 빈 배열**이 된다 — 200 OK인데 0건이라 조용히 틀린다.
   *
   * 전수 감사(PD 조회 14 SP · ERP-DB-MAIN/EVDM · 2026-07-29 11:33 · READ-ONLY):
   *   · `_SPDBOMDeptAuthorityQuery` — 기본 경로 **없음** → tag 필수 (D/I/G)
   *   · `_SPDROUFactUnitItemQuery`(970) · `_SPDBOMListQuery`(3281)
   *     — `IF 'PN'` 분기가 있으나 **기본 경로 있음** → `'Q'`로 정상. 단 `'PN'` 모드는 미지원
   *   · 나머지 11본 — `@WorkingTag` 무관
   *
   * 새 조회를 붙일 땐 **SP 원문에서 `@WorkingTag` 분기와 기본 경로 유무를 먼저 확인하라.**
   * 테스트 대조군(`direct()`)에도 **같은 tag**를 넘겨야 한다 — 아니면 대조군이 피검체와
   * 같은 결함을 공유해 `0 === 0`으로 초록이 된다(C-1이 정확히 그렇게 통과했다).
   */
  workingTag?: string;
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

/**
 * registry가 선언한 SP 전체 집합.
 *
 * ⚠ **런타임 실행 가드로 쓰지 마라** (QA R02-11 / ARCH-02 이슈3, 2026-07-28).
 *
 * 과거 `execWriteChain`이 `spWhitelist(reg)`를 만들어 `reg.chains[chainKey]`의 각 step을
 * 검사했는데, whitelist가 바로 그 chains의 합집합이라 **정의상 항상 true**였다.
 * 항진명제라 절대 발화하지 않으면서 "SP 실행이 방어되고 있다"는 착각만 만들었다
 * (R01에서 내가 인젝션 방어 근거로 이걸 들었고, QA가 그 오판을 잡았다).
 * → 런타임 검사는 **제거**했다.
 *
 * ### 실제 방어의 근거 (불변식)
 * **registry는 반드시 코드 내 리터럴이어야 한다.** SP명이 코드에 박혀 있고 값만
 * 파라미터화되므로 임의 SP 실행 경로가 없다. 이 불변식이 유일한 방어다.
 *
 * ### 조건부 트리거
 * registry를 DB·설정·API 등 **동적 소스**에서 읽도록 바꾸는 순간 위 불변식이 깨진다.
 * 그때는 반드시 **독립 소스 기반 화이트리스트**(추출기 산출 JSON)를 함께 도입해야 한다.
 * 자기 자신을 근거로 만든 화이트리스트는 방어가 아니다.
 * (현재 로드맵에 동적 소스 계획 없음 — `docs/pop-meta-crud/INDEX.md` "화면별 수작업 SP 계약")
 *
 * 지금 계약 검증은 **빌드타임 드리프트 테스트**가 담당한다:
 * registry ↔ 추출기 JSON(ERP 메타 독립 소스) 대조 — 선례 `pd-base-process.int.spec.ts`.
 * 이 함수는 그 테스트·디버깅용 조회 헬퍼로만 남긴다.
 */
export function spWhitelist(reg: MetaCrudRegistry): Set<string> {
  return new Set<string>([
    ...Object.values(reg.queries).map((q) => q.sp),
    ...Object.values(reg.chains).flatMap((c) => c.map((s) => s.sp)),
  ]);
}

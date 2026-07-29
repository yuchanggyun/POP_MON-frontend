import { MetaCrudRegistry } from '../../pop/meta-crud/meta-crud.types';

/**
 * 공정흐름유형등록 (제뉴인 원본, PgmSeq 145 / FrmPDProcType)
 *
 * 측정: ERP-DB-MAIN / EVDM · 2026-07-28 22:17 · READ-ONLY
 * 실측 도구: `ksystem_cli/core/prod_readonly.py` · 재현: `.tmp/recon_145.py`
 * 상세: vault `W1-04-공정흐름유형등록-145-실측.md`
 *
 * ── 범위: 조회 + **저장(ARCH-03 판정 반영, 2026-07-29)** ────────────────────
 *   저장은 마스터 2단 + 아이템 2단 = 독립 체인 2개다. 설계 판단 2건이 해소됐다:
 *
 *   ① **다중 블록 봉투 — 문제가 아니었다.** `_SPDProcTypeSave`가 L30에서 DataBlock2를
 *      읽지만 **데이터를 쓰지 않는다.** L36-43의 INSERT 출처는
 *      `#TPDProcType`(마스터 temp) JOIN `_TPDProcTypeItem`(**실테이블**)이고,
 *      `#TPDProctypeItem`은 SELECT 절에 한 번도 없다 — INSERT 대상일 뿐이다.
 *      DataBlock2의 역할은 **임시테이블 스키마 확보**이며 그 스키마는 봉투가 아니라
 *      `_TCAServiceDataBlockSQL(929, DataBlock2)` 메타에서 온다(932자, 존재 확인).
 *      `OPENXML`은 노드가 없으면 오류가 아니라 **0행**이다.
 *      → **빈 봉투가 원본 동등이다. 엔진을 고치지 않는다.**
 *
 *      ★★ **역방향 주의 — 직관과 반대다.** DataBlock2를 *채워* 보내면 사용자 행 위에
 *      실테이블 조인 행이 **누적**되고 `_SCOMLog`가 `_TPDProctypeItemLog`에 중복 로그를
 *      남긴다. **채우는 쪽이 오염이다.** 그래서 `chainDataBlocks.saveMaster='DataBlock1'`이다.
 *
 *   ② **계단삭제·타 테이블 갱신 — 실재 위험. 태그별 분할 개방으로 대응한다.**
 *      L72 `DELETE _TPDProcTypeItem` (계단삭제)
 *      L99 `UPDATE _TPDROUItemProcRev SET ProcRevName = B.ProcTypeName`
 *          조건은 `WorkingTag='U' AND Status=0` 뿐 — **이름이 안 바뀌어도 덮어쓴다**
 *          (Remark만 고쳐도 실행된다). 파급 평균 57.6행 / **최대 3,435행**.
 *      → 상세와 개방 조건은 아래 `PD_PROC_TYPE_WRITE_TAGS` 참조.
 *
 * ── SP 체인 (실측, 저장분은 참고용) ────────────────────────────────────────
 *   outer ServiceSeq 933 → inner ProcessServiceSeq **929**
 *     933.M1 조회       → 929.M1 `_SPDProcTypeQuery`
 *     933.M2 마스터저장 → 929.M5 `_SPDProcTypeCheck`(Order1/143001/original)
 *                       → 929.M2 `_SPDProcTypeSave`(Order2/143002/previous)
 *     933.M5 아이템저장 → 929.M6 `_SPDProcTypeItemCheck`(Order1/143001/original)
 *                       → 929.M4 `_SPDProcTypeItemSave`(Order2/143002/previous)
 *   봉투: svc 929에 **DataBlock1(마스터) + DataBlock2(아이템)** 둘 다 존재.
 *
 * ── 조회 계약 ──────────────────────────────────────────────────────────────
 *   `_SPDProcTypeQuery` / DataBlock1 / 입력 `ProcTypeName NVARCHAR(80)` (접두 LIKE, ESCAPE 없음)
 *   출력 5컬럼: ProcTypeSeq, ProcTypeName, FileSeq, FileName, Remark
 *   **ORDER BY 없음** → 웹이 정렬을 명시한다(3590과 같은 패턴, 969와는 반대).
 *
 * ── 테이블 (운영 실측) ─────────────────────────────────────────────────────
 *   `_TPDProcType` 8컬럼 · 회사1 **1,651행** — ProcTypeName nvarchar(**40**) / FileName(500) / Remark(1000)
 *   `_TPDProcTypeItem` 17컬럼 · 회사1 **3,769행**
 *   삭제가드: 두 테이블 모두 `_TPDROUItemProcRev.ProcTypeSeq` **1건(단일키)**
 *     → 969(품목별공정흐름유형등록)와 **같은 테이블을 공유**한다. 두 화면이 서로를 막는다.
 *
 * ── 채번 (저장 구현 시 주의) ───────────────────────────────────────────────
 *   `_SPDProcTypeCheck`가 `_SCOMCreateSeq('_TPDProcType','ProcTypeSeq',@Count)` +
 *   `SET ProcTypeSeq = @ProcTypeSeq + DataSeq` → **ARCH-01 채번 이슈 해당 화면**이다.
 *   공유 엔진의 `DataSeq` 그룹별 1-based 수정이 반드시 적용된 상태여야 한다(반영 완료).
 */
export const PD_PROC_TYPE_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdProcType',
  pgmSeq: 145,
  defaultServiceSeq: 929,
  queries: {
    list: { sp: '_SPDProcTypeQuery', dataBlock: 'DataBlock1' },
  },
  chains: {
    /** 마스터(공정흐름유형) — 933.M2 → 929.M5 Check → 929.M2 Save */
    saveMaster: [
      { sp: '_SPDProcTypeCheck', input: 'original' },
      { sp: '_SPDProcTypeSave', input: 'previous' },
    ],
    /** 아이템(유형별 공정 순서) — 933.M5 → 929.M6 Check → 929.M4 Save */
    saveItem: [
      { sp: '_SPDProcTypeItemCheck', input: 'original' },
      { sp: '_SPDProcTypeItemSave', input: 'previous' },
    ],
  },
  /**
   * ★ 마스터는 **DataBlock1만** 싣는다 (ARCH-03 ①).
   *   `_SPDProcTypeSave`가 DataBlock2도 열지만 스키마 확보용일 뿐이라 비워야 원본과 같다.
   *   채우면 로그가 중복된다 — 직관과 반대이므로 여기를 고치기 전에 위 주석을 읽어라.
   */
  chainDataBlocks: { saveMaster: 'DataBlock1', saveItem: 'DataBlock2' },
  writeGateEnvKey: 'PD_PROC_TYPE_WRITE_ENABLED',
};

/**
 * ★ 태그별 분할 개방 (ARCH-03 §3) — `PD_PROC_TYPE_WRITE_ENABLED` 값이 곧 허용 태그 집합이다.
 *
 * 이 화면은 태그마다 **위험 크기가 완전히 다르다**. 하나의 on/off로 열면 가장 위험한 것까지
 * 함께 열린다. 그래서 게이트를 불리언이 아니라 **태그 집합**으로 만든다.
 *
 * | 값 | 허용 | 위험 | 근거 |
 * |---|---|---|---|
 * | (미설정) | 없음 | — | 기본 차단 |
 * | `A` | 신규만 | **969 파급 0** | `UPDATE _TPDROUItemProcRev`는 `WorkingTag='U'` 조건이라 안 탄다 |
 * | `AD` | 신규·삭제 | 중 | D도 U 조건을 안 탄다. 단 계단삭제(`DELETE _TPDProcTypeItem`) 발생.<br>가드가 1,651건 중 **1,362건 차단**(82.5%) → 실제 실행 가능 289건 |
 * | `ADU` | 전부 | **높음** | U는 파급 최대 3,435행 + **가드 없음**(`IsUpdateCheck=NULL`) + 로그 없음 |
 *
 * 측정: ERP-DB-MAIN / EVDM · 2026-07-29 13:18 · READ-ONLY
 *
 * ⚠ **`U` 개방은 사장 별도 결재 사항**이다. 열기 전에 반드시 보고할 것:
 *   `ProcRevName ≠ ProcTypeName` 인 행이 **6,884행 / 128유형** 실재하고 값이 리비전코드 `'00'`이다.
 *   (BOP/BOM 업로드 계열로 생성돼 145 경로를 안 탄 데이터로 추정)
 *   U를 열면 그 128유형을 건드리는 순간 `'00'`이 유형명으로 **덮어써진다** — 되돌릴 로그도 없다.
 *
 * ⚠ **`true`를 쓰지 마라.** 다른 화면의 게이트와 형태가 달라 헷갈리기 쉬운데, 여기서
 *   `'true'`는 알 수 없는 태그로 취급되어 **전부 차단**된다(안전한 방향으로 실패시킨다).
 */
export const PD_PROC_TYPE_WRITE_TAGS = {
  /** 허용 가능한 태그 — 이 집합 밖의 문자가 env에 있으면 설정 오류로 400 */
  ALL: ['A', 'U', 'D'] as const,
  /** U는 별도 결재가 필요한 태그 */
  APPROVAL_REQUIRED: ['U'] as const,
} as const;

/**
 * ★ 동시 개방 금지 조합 (ARCH-03 §2-c).
 *
 * 145와 969는 **같은 테이블 `_TPDROUItemProcRev`를 쓴다.**
 *   · 145 저장: `UPDATE _TPDROUItemProcRev SET ProcRevName` (최대 3,435행)
 *   · 969 저장: 같은 테이블에 DELETE/UPDATE/INSERT 전부
 * 엔진에 파이프라인 전체 트랜잭션이 없어(체인당 독립 커밋) **락 경합이 성립한다.**
 * → 두 게이트가 동시에 열려 있으면 서비스가 거부한다.
 */
export const PD_PROC_TYPE_CONFLICTING_GATES: readonly string[] = [
  'PD_ROU_ITEM_PROC_TYPE_WRITE_ENABLED', // 969 품목별공정흐름유형등록
];

/**
 * 삭제가드 — `_TCOMCodeDeleteCheck` 실측 (2026-07-29 13:1x, ERP-DB-MAIN/EVDM).
 *
 * ★ **마스터와 아이템의 U 정책이 다르다** — 복붙하면 틀린다.
 *   · 294 `_TPDProcType`     → `IsCheck='1'`, **`IsUpdateCheck=NULL`** → D만 차단, **U 무방비**
 *   · 937 `_TPDProcTypeItem` → `IsCheck='1'`, **`IsUpdateCheck='1'`** → D·U 모두 차단
 *   둘 다 참조처는 `_TPDROUItemProcRev.ProcTypeSeq`(단일키)로 같다.
 *
 * 실행 가능 건수: 마스터 1,651 중 289 / 아이템 3,769 중 832.
 */
export const PD_PROC_TYPE_DELETE_GUARDS: readonly {
  checkSeq: number;
  table: string;
  useTable: string;
  useColumn: string;
  blocksDelete: boolean;
  blocksUpdate: boolean;
}[] = [
  {
    checkSeq: 294,
    table: '_TPDProcType',
    useTable: '_TPDROUItemProcRev',
    useColumn: 'ProcTypeSeq',
    blocksDelete: true,
    blocksUpdate: false, // ★ IsUpdateCheck = NULL
  },
  {
    checkSeq: 937,
    table: '_TPDProcTypeItem',
    useTable: '_TPDROUItemProcRev',
    useColumn: 'ProcTypeSeq',
    blocksDelete: true,
    blocksUpdate: true, // ★ IsUpdateCheck = '1'
  },
];

/** `_TPDProcTypeItem` 컬럼 폭·타입. 저장 DTO 상한의 정본(문자수 기준). */
export const PD_PROC_TYPE_ITEM_COLUMN_LIMITS = {
  /** nchar(1) 플래그들 — '0'/'1'만 */
  flags: ['IsProcQC', 'IsLastProc', 'IsBNProc', 'IsCriticalPath'] as const,
  /** int 필드 */
  ints: [
    'ProcTypeSeq',
    'Serl',
    'ProcSeq',
    'ProcNo',
    'ToProcNo',
    'SMToProcMovQty',
  ] as const,
  /** decimal 필드 (NULL 허용은 Mat/Lab/Etc 3종) */
  decimals: [
    'OverLapRate',
    'MatCostRate',
    'LabCostRate',
    'EtcCostRate',
  ] as const,
} as const;

/** `_SPDProcTypeQuery` 입력 상한 — SP WITH 절 선언 폭 */
export const PD_PROC_TYPE_QUERY_LIMITS = { ProcTypeName: 80 } as const;

/** `_TPDProcType` 컬럼 폭(문자수). 저장 구현 시 DTO 상한의 정본. */
export const PD_PROC_TYPE_COLUMN_LIMITS = {
  ProcTypeName: 40,
  FileName: 500,
  Remark: 1000,
} as const;

import { MetaCrudRegistry } from '../../pop/meta-crud/meta-crud.types';

/**
 * 공정흐름유형등록 (제뉴인 원본, PgmSeq 145 / FrmPDProcType)
 *
 * 측정: ERP-DB-MAIN / EVDM · 2026-07-28 22:17 · READ-ONLY
 * 실측 도구: `ksystem_cli/core/prod_readonly.py` · 재현: `.tmp/recon_145.py`
 * 상세: vault `W1-04-공정흐름유형등록-145-실측.md`
 *
 * ── ★ 현재 범위: **조회만** ─────────────────────────────────────────────────
 *   저장(마스터 2단 + 아이템 2단 = 4단계)은 **미구현**이다. 이유는 설계 판단이 필요해서다:
 *     (1) `_SPDProcTypeSave`가 한 봉투에서 **DataBlock1과 DataBlock2를 둘 다 읽는다**(L30).
 *         현재 엔진의 `chainDataBlocks`는 체인당 블록 1개를 가정한다.
 *     (2) 마스터 삭제가 **계단삭제 + 타 테이블 갱신**을 한다:
 *         L72 `DELETE _TPDProcTypeItem` / L99 `UPDATE _TPDROUItemProcRev`
 *         → 영향이 이 화면 밖(품목별 라우팅 78,440행)으로 나간다.
 *   → ARCH 요청 진행 중. 판단 전까지 저장 체인을 registry에 넣지 않는다
 *     (넣어두면 게이트만 열리면 실행 가능해져 위험하다).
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
  // 저장 체인 미등록 — 위 §현재 범위 참조. 설계 판단 후 추가한다.
  chains: {},
  writeGateEnvKey: 'PD_PROC_TYPE_WRITE_ENABLED',
};

/** `_SPDProcTypeQuery` 입력 상한 — SP WITH 절 선언 폭 */
export const PD_PROC_TYPE_QUERY_LIMITS = { ProcTypeName: 80 } as const;

/** `_TPDProcType` 컬럼 폭(문자수). 저장 구현 시 DTO 상한의 정본. */
export const PD_PROC_TYPE_COLUMN_LIMITS = {
  ProcTypeName: 40,
  FileName: 500,
  Remark: 1000,
} as const;

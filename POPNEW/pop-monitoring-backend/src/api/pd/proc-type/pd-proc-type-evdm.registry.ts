import { MetaCrudRegistry } from '../../pop/meta-crud/meta-crud.types';

/**
 * 공정흐름유형등록_evdm (2002658 / FrmPDProcType_evdm) — **조회 전용으로만 등록**.
 *
 * 측정: ERP-DB-MAIN / EVDM · 2026-07-29 16:37~16:40 · READ-ONLY
 * 도구: `ksystem_cli/core/prod_readonly.py` (SP 원문 직독)
 *
 * ── ★ 표준 145와의 관계 ────────────────────────────────────────────────────
 *   **마스터 조회는 표준 145와 완전히 같다** — SP `_SPDProcTypeQuery`, ServiceSeq **929**,
 *   DataBlock1, 입력 `ProcTypeName NVARCHAR(80)` 1개. 출력도 같다
 *   (`ProcTypeSeq, ProcTypeName, FileSeq, FileName, Remark` FROM `_TPDProcType`).
 *
 *   EVDM 변형의 실체는 **디테일 그리드**다. 화면 config(SS2)가 표준(17컬럼)보다 5개 많은
 *   `BizUnitName · WCName · TimeUnitName · StdWorkTime · WC` 를 갖는데,
 *   **마스터 조회 SP는 이 컬럼들을 단 한 번도 내보내지 않는다**(원문 등장 0회 — 실측).
 *
 * ── ★ 이 디테일 조회는 화면 config 의 actions 에 없었다 ─────────────────────
 *   `screen-config/pd-meta/pd-base-proc-type-evdm.json` 의 actions 에는 조회/저장/삭제만 있고
 *   디테일 조회가 빠져 있다. 운영 메타DB에서 **ServiceSeq 2000209 의 메서드를 직접 조회**해
 *   `M1 Check / M2 Save / **M3 evdm_SPDProcTypeSubQuery**` 를 찾아냈다.
 *   → **config 의 actions 만 믿으면 화면 절반이 빈다.** 서비스 메서드를 직접 확인할 것.
 *
 * ── 계약 (SP 원문 실측) ────────────────────────────────────────────────────
 *   `evdm_SPDProcTypeSubQuery` — ServiceSeq **2000209**, 입력 **DataBlock1 `ProcTypeSeq INT`** 1개
 *   ★ `ORDER BY A.ProcNo, B.ProcName` **있음** → 재정렬 금지(공정 순서가 업무 의미를 갖는다)
 *   ★ `@WorkingTag` 분기 **없음**(선언에만 등장) → 엔진 기본값 `'Q'` 안전
 *   READ-ONLY 확증: 실테이블 DML 0건(검출된 `UPDATE DATE` 는 헤더 주석의 오탐)
 *
 * 쓰기(`evdm_SPDProcTypeSubCheck/Save`)는 **등록하지 않는다** — 조회 전용으로 열고,
 * 쓰기는 145와 같은 태그 게이트 정책·NET-ZERO·결재를 거친 뒤에 별도로 다룬다.
 */
export const PD_PROC_TYPE_EVDM_REGISTRY: MetaCrudRegistry = {
  screenKey: 'pdProcTypeEvdm',
  pgmSeq: 2002658,
  // 마스터 조회는 표준과 같은 서비스(929)를 탄다. 디테일만 2000209 로 오버라이드한다.
  defaultServiceSeq: 929,
  queries: {
    list: { sp: '_SPDProcTypeQuery', dataBlock: 'DataBlock1' },
    detail: {
      sp: 'evdm_SPDProcTypeSubQuery',
      dataBlock: 'DataBlock1',
      serviceSeq: 2000209,
    },
  },
  chains: {},
  writeGateEnvKey: 'PD_PROC_TYPE_EVDM_WRITE_ENABLED', // 미사용(조회 전용)
};

/** SP `OPENXML ... WITH` 절이 선언한 폭. `sys.columns.max_length`가 아니라 이게 계약이다. */
export const PD_PROC_TYPE_EVDM_QUERY_LIMITS = {
  /** `_SPDProcTypeQuery` — `ProcTypeName NVARCHAR(80)` */
  ProcTypeName: 80,
} as const;

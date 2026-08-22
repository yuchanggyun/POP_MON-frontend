import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/**
 * POP 공정계획결과조회_evdm (2003597) — spec 2026-08-05-plan-result-design.md
 * 조회+쓰기1(일정변경 교정 포팅). 독립 Svc2003101(형제 화면과 SP 공유 0 — 단 저장 SP만 화면9와 물리 공유).
 * ★shiftAll 스텝 serviceSeq=2003109: SP evdm_SPDPOPProcPlanResultUpdate는 화면9 W4에서
 *   Svc2003109/DataBlock1 봉투로 NET-ZERO 실증됨(같은 SP 1본). Svc2003101 봉투(29필드)도
 *   PoPProcSeq/ProdPlanSeq/AddDate를 갖지만 실증된 계약을 쓴다.
 * ★원본 결함 미재현(recon §0/§4): 원본은 공정행 전행을 이 계획단위 SP에 제출해 반복 시프트
 *   위험이 있었다 — 웹은 DTO dedupe로 "행=계획" 계약을 복원한다(dto/shift.dto.ts).
 * ★디렉터리/파일명 `plan-result-view`(view 접미): `src/api/pop/plan-result/`엔 이미 배포된
 *   화면10 batch1 구현(dash 라우트 `/api/pop/plan-result`, 2026-07-22 readonly-design)이 존재해
 *   동일 파일명 충돌 → 총괄 결정(2026-08-23, 옵션b 공존)으로 이 디렉터리로 분리했다. batch1은 무접촉.
 */
export const PLAN_RESULT_VIEW_REGISTRY: MetaCrudRegistry = {
  screenKey: 'planResultView',
  pgmSeq: 2003597,
  defaultServiceSeq: 2003101,
  queries: {
    list: { sp: 'evdm_SPDPOPProcPlanResultQuery', dataBlock: 'DataBlock1' },
  },
  chains: {
    shiftAll: [{ sp: 'evdm_SPDPOPProcPlanResultUpdate', input: 'original', serviceSeq: 2003109 }],
  },
  chainDataBlocks: { shiftAll: 'DataBlock1' },
  writeGateEnvKey: 'POP_META_PLANRESULT_WRITE_ENABLED',
};

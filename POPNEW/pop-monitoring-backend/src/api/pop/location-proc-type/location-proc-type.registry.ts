import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/** POP 생산로케이션작업공정_evdm (2003594) — docs/pop-meta-crud/2026-07-08-location-proc-type-spec.md §4 */
export const LOCATION_PROC_TYPE_REGISTRY: MetaCrudRegistry = {
  screenKey: 'locationProcType',
  pgmSeq: 2003594,
  defaultServiceSeq: 2003115,
  queries: {
    list: { sp: 'evdm_SPDLocationItemQuery' },
  },
  chains: {
    save: [
      // _WEB 사본: 원본 Check(evdm_SPDLocationItemCheck)는 2025-09-17 회귀로 ProcTypeSeq!=0 필수화 →
      // 화면이 ProcTypeSeq 미제공이라 저장 불가. _WEB은 그 거부만 제거(원본 불변, .206에 별도 객체).
      // 상세: docs/pop-meta-crud/evidence/location-proc-type-netzero.md
      { sp: 'evdm_SPDLocationItemCheck_WEB', input: 'original' },
      { sp: 'evdm_SPDLocationItemSave', input: 'previous' },
    ],
  },
  writeGateEnvKey: 'POP_META_LOCPROC_WRITE_ENABLED',
  dataBlock: 'DataBlock2', // 화면2 SP는 _SCAOpenXmlToTemp 'DataBlock2' (Task 3 엔진 지원)
};

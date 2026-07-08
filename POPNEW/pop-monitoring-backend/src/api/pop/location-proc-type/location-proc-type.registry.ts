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
      { sp: 'evdm_SPDLocationItemCheck', input: 'original' },
      { sp: 'evdm_SPDLocationItemSave', input: 'previous' },
    ],
  },
  writeGateEnvKey: 'POP_META_LOCPROC_WRITE_ENABLED',
  dataBlock: 'DataBlock2', // 화면2 SP는 _SCAOpenXmlToTemp 'DataBlock2' (Task 3 엔진 지원)
};

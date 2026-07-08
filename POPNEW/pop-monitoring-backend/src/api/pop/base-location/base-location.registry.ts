import { MetaCrudRegistry } from '../meta-crud/meta-crud.types';

/**
 * POP 공정로케이션_evdm (PgmSeq 2003588) — 실측 근거:
 * docs/pop-meta-crud/2026-07-07-base-location-spec.md §4-5
 * ServiceSeq 2003115 = 데이터-POP 생산_evdm (_SCAOpenXmlToTemp 스키마)
 */
export const BASE_LOCATION_REGISTRY: MetaCrudRegistry = {
  screenKey: 'baseLocation',
  pgmSeq: 2003588,
  defaultServiceSeq: 2003115,
  queries: {
    list: { sp: 'evdm_SPDLocationQuery' },
  },
  chains: {
    save: [
      { sp: 'evdm_SPDLocationCheck', input: 'original' },
      { sp: 'evdm_SPDLocationSave', input: 'previous' },
    ],
  },
  writeGateEnvKey: 'POP_META_LOCATION_WRITE_ENABLED',
};

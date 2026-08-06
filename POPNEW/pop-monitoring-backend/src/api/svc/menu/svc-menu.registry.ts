export interface SvcScreen { route: string; label: string; pgmSeq: number; write: boolean }
export const SVC_SCREENS: SvcScreen[] = [
  { route: 'warranty-period', label: '판매보증기간관리', pgmSeq: 2002688, write: true },
  { route: 'shipment', label: '제품출하내역', pgmSeq: 2002618, write: false },
  { route: 'shipment-tc', label: '제품출하내역TC', pgmSeq: 2003324, write: false },
  { route: 'reception', label: '서비스접수', pgmSeq: 2000040, write: true },
  { route: 'reception-inquiry', label: '서비스접수조회', pgmSeq: 2002624, write: false },
  { route: 'process', label: '서비스처리', pgmSeq: 2000042, write: true },
  { route: 'repair-order-inquiry', label: '서비스정비지시조회', pgmSeq: 2002633, write: false },
  { route: 'process-inquiry', label: '서비스처리조회', pgmSeq: 2002639, write: false },
  { route: 'process-inquiry-tc', label: '서비스처리조회TC', pgmSeq: 2003325, write: false },
  { route: 'process-cost-inquiry', label: '서비스처리비용조회', pgmSeq: 2002628, write: false },
  { route: 'parts-usage', label: '서비스처리부품사용내역', pgmSeq: 2003384, write: false },
  { route: 'repair-result', label: '서비스정비처리결과', pgmSeq: 2003316, write: true },
  { route: 'repair-result-inquiry', label: '서비스정비처리결과조회', pgmSeq: 2003326, write: false },
];

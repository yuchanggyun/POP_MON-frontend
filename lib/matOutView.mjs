// frontend/lib/matOutView.mjs
// 자재출고 조회 화면의 표시 로직 — JSX와 분리해 단위 테스트가 가능하도록 둔다.
// (pages/mat-out/index.js 가 이 모듈을 import 한다)

/**
 * 탭 정의 — 원본 제뉴인 화면 1:1 대응.
 * texts 의 label 은 원본 화면 _TCAPgmControls.ControlCaption 실측값.
 */
export const TABS = [
  {
    id: 'req-list',
    title: '자재출고요청조회',
    origin: '5369',
    dateFrom: 'ReqDate',
    dateTo: 'ReqDateTo',
    dateLabel: '요청일',
    texts: [
      { key: 'OutReqNo', label: '요청번호' },
      { key: 'WorkOrderNo', label: '작업지시번호' },
      { key: 'ProdPlanNo', label: '생산계획번호' },
      { key: 'ProdReqNo', label: '생산의뢰번호' },
    ],
  },
  {
    id: 'req-item-list',
    title: '자재출고요청품목조회(생산)',
    origin: '1037',
    dateFrom: 'ReqDate',
    dateTo: 'ReqDateTo',
    dateLabel: '요청일',
    texts: [
      { key: 'OutReqNo', label: '요청번호' },
      { key: 'WorkOrderNo', label: '작업지시번호' },
      { key: 'ProcName', label: '공정' },
      { key: 'ItemNo', label: '자재번호' },
      { key: 'ItemName', label: '자재명' },
      { key: 'PJTNo', label: '프로젝트번호' },
      { key: 'ProdPlanNo', label: '생산계획번호' },
    ],
  },
  {
    id: 'proc-item-list',
    title: '자재출고조회(자재별)',
    origin: '1039',
    dateFrom: 'MatOutDate',
    dateTo: 'MatOutDateTo',
    dateLabel: '출고일',
    texts: [
      { key: 'MatOutNo', label: '출고번호' },
      { key: 'OutReqNo', label: '출고요청번호' },
      { key: 'WorkOrderNo', label: '작업지시번호' },
      { key: 'EmpName', label: '출고자명' },
      { key: 'ItemNo', label: '자재번호' },
      { key: 'ItemName', label: '자재명' },
      { key: 'ItemLotNo', label: 'LotNo' },
      { key: 'ProdPlanNo', label: '생산계획번호' },
    ],
  },
  // ── 2차 전환 3종 (2026-07-29) ──────────────────────────────────────────────
  // texts 에는 SP의 **살아있는** 조건만 넣는다. 주석 처리된 조건을 화면에 노출하면
  // 사용자가 "걸었는데 안 걸러졌다"고 오독한다(1036 의 EmpName/DeptName/POType 제외 사유).
  {
    id: 'proc-good-list',
    title: '자재출고조회(품목별)',
    origin: '4013',
    dateFrom: 'MatOutDate',
    dateTo: 'MatOutDateTo',
    dateLabel: '출고일',
    texts: [
      // ⚠ 봉투 필드명이 `WorkOrderNo_Q` 다(원문 실측). 화면 라벨은 작업지시번호.
      { key: 'WorkOrderNo_Q', label: '작업지시번호' },
      { key: 'EmpName', label: '출고자명' },
    ],
  },
  {
    id: 'osp-mat-delv-req-list',
    title: '자재출고요청품목조회(외주)',
    origin: '1036',
    dateFrom: 'PODateFr',
    dateTo: 'PODateTo',
    dateLabel: '외주발주일',
    texts: [
      { key: 'PONo', label: '외주발주번호' },
      { key: 'WorkOrderNo', label: '작업지시번호' },
      { key: 'AssyItemNo', label: '외주품번' },
      { key: 'AssyItemName', label: '외주품명' },
      { key: 'MatItemNo', label: '자재번호' },
      { key: 'MatItemName', label: '자재명' },
      { key: 'ProdPlanNo', label: '생산계획번호' },
    ],
  },
  {
    id: 'sfc-mat-progress-list',
    title: '작업지시별자재조회',
    origin: '4544',
    dateFrom: 'WorkOrderDate',
    dateTo: 'WorkOrderDateTo',
    dateLabel: '작업지시일',
    // 운영 실측(2026-07): 기간만 31일 = 20,000행 절단 / 29.8초.
    // 워크센터 1건 추가 시 542행 / 1.7초 — 조건 하나로 18배 빨라진다. 사용자에게 알린다.
    hint: '기간만으로 한 달을 조회하면 2만 건 이상이라 30초가 걸리고 잘립니다. 워크센터·부서·제품 중 하나를 함께 지정하면 훨씬 빠릅니다.',
    texts: [
      { key: 'WorkOrderNo', label: '작업지시번호' },
      { key: 'ProcName', label: '공정' },
      { key: 'WorkCenterName', label: '워크센터' },
      { key: 'DeptName', label: '생산부서' },
      { key: 'GoodItemNo', label: '제품번호' },
      { key: 'GoodItemName', label: '제품명' },
      { key: 'MatItemNo', label: '자재번호' },
      { key: 'MatItemName', label: '자재명' },
    ],
  },
];

export function findTab(id) {
  return TABS.find((t) => t.id === id) ?? TABS[0];
}

/** YYYYMMDD → YYYY-MM-DD (표시 전용) */
export function fmtYmd(v) {
  const s = String(v ?? '').trim();
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s;
}

/** 수량·금액 — 0과 빈 값은 공백으로, 그 외는 천단위 구분(소수 4자리까지) */
export function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (n === 0) return '';
  return n.toLocaleString('ko-KR', { maximumFractionDigits: 4 });
}

/** 체크박스형 컬럼('1'/'0' 또는 1/0) → 'Y'/공백. 원본 그리드의 CellType=4 대응. */
export function fmtBool(v) {
  if (v === null || v === undefined || v === '') return '';
  const s = String(v).trim();
  return s === '1' || s.toUpperCase() === 'Y' ? 'Y' : '';
}

/** input[type=date] 값(YYYY-MM-DD) → SP 봉투 값(YYYYMMDD) */
export function toYmd(d) {
  return String(d ?? '').replace(/-/g, '');
}

/** 기본 조회기간 = 당월 1일 ~ 오늘 */
export function defaultRange(today = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const f = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return { from: f(new Date(today.getFullYear(), today.getMonth(), 1)), to: f(today) };
}

/**
 * 조회 요청 쿼리스트링을 만든다 — 빈 조건은 싣지 않고, 탭 정의 밖 키는 무시한다.
 * @returns {string} 예: 'ReqDate=20250101&ReqDateTo=20250131&OutReqNo=202501010001'
 */
export function buildQueryString(tab, range, texts = {}) {
  const params = new URLSearchParams();
  params.set(tab.dateFrom, toYmd(range?.from));
  params.set(tab.dateTo, toYmd(range?.to));
  for (const t of tab.texts) {
    const v = String(texts[t.key] ?? '').trim();
    if (v) params.set(t.key, v);
  }
  return params.toString();
}

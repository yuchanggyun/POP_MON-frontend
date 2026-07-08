// /bom-hub-buyreq — BOMHub 일괄품의 웹 조회 화면 (원본 FrmPDGroupStructureBuyReq_evdm, PgmSeq=2003497, 조회 전용).
// /bom-hub 자매 화면과의 핵심 차이: /bom-hub은 호기 1개 클릭→단일 PBOM 자동로드. 여기는 제품 다중선택(체크박스)→버튼으로 1회 집계 POST.
// 쓰기(Task 10)·점프(후속)는 이 태스크에서 비활성. 데이터는 오직 fetch(API 라우트)로만 유입 — 서버 전용 bomHubBuyReq.mjs를 직접 import 금지.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import styles from './BomHubBuyReq.module.css';
import FilterPanel from './FilterPanel';
import ProductGrid from './ProductGrid';
import BomGrid from './BomGrid';
import ColumnPicker from './ColumnPicker';
import Toolbar from './Toolbar';
import { DEFAULT_BOM_KEYS, DEFAULTS } from '../../lib/bomHubBuyReqCodes.mjs';

const VISIBLE_COLS_STORAGE_KEY = 'bomhub.buyreq.visibleCols.v1'; // /bom-hub의 v2 키와 구분
const DEFAULT_FILTERS = { poYn: false, isStop: false, poChk: false, poStatus: DEFAULTS.poStatus };

export default function BomHubBuyReqPage() {
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(DEFAULTS.bizUnit); // 0 = 전체 (콤보에서 사업부문 선택)
  const [selectedSpec, setSelectedSpec] = useState(null);   // 선택된 사양구조 행 {BizUnit, SpecSeq, SpecName}
  const [orders, setOrders] = useState([]);                 // 제품/수주정보 목록
  const [selectedIds, setSelectedIds] = useState(() => new Set()); // 다중선택 Set<OrderInfoSeq> (불변 갱신)
  const [inOutCheckYN, setInOutCheckYN] = useState(DEFAULTS.inOutCheckYN === '1'); // '0'→false(출하완료제외 해제)
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [bomRows, setBomRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [meta, setMeta] = useState(null);
  const [visibleCols, setVisibleCols] = useState(DEFAULT_BOM_KEYS); // 초기값=기본 컬럼(SSR-safe)
  const isFirstColsMount = useRef(true); // 마운트 직후 저장 effect가 복원 전 기본값으로 덮어쓰는 것 방지
  const bomReqSeq = useRef(0); // 집계 요청 시퀀스 토큰 — 늦게 도착한 이전 응답이 최신 상태를 덮어쓰는 레이스 방지

  // 표시 컬럼 복원 (localStorage — BOM_GRID_COLS에 없는 저장 키는 index.js가 아니라 ColumnPicker/BomGrid가 방어)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(VISIBLE_COLS_STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length > 0) setVisibleCols(arr);
    } catch { /* localStorage 접근 불가 시 기본값 유지 */ }
  }, []);

  // 표시 컬럼 저장 (마운트 직후 첫 실행은 skip해 위 복원 effect와의 레이스 방지)
  useEffect(() => {
    if (isFirstColsMount.current) { isFirstColsMount.current = false; return; }
    try { localStorage.setItem(VISIBLE_COLS_STORAGE_KEY, JSON.stringify(visibleCols)); } catch { /* ignore */ }
  }, [visibleCols]);

  // 하위 컨텍스트 전체 리셋 — 진행 중 집계 응답 무효화 + 다중선택/BOM 클리어 (사업부문·사양구조 변경 시)
  const resetDownstream = () => {
    bomReqSeq.current += 1;
    setSelectedIds(new Set());
    setBomRows(null);
    setMeta(null);
    setError(null);
    setLoading(false);
  };

  // 필터 변경 리셋 — 표시된 집계는 이전 필터값으로 계산되어 stale이므로 무효화+클리어. 단 제품 선택은 유지(사용자가 새 필터로 재조회).
  const invalidateBom = () => {
    bomReqSeq.current += 1;
    setBomRows(null);
    setMeta(null);
    setError(null);
    setLoading(false);
  };

  useEffect(() => {
    fetch('/api/bom-hub-buyreq/spec-structures')
      .then((r) => r.json())
      .then((j) => (j.ok ? setSpecs(j.data.rows) : setError(j.error)))
      .catch(() => setError('사양구조 조회 실패'));
  }, []);

  // 제품/수주정보 로드 — spec 행의 BizUnit을 사용(전체 모드에서도 정확). 컨텍스트 변경이므로 하위 전체 리셋.
  const loadOrders = useCallback((spec, inOut) => {
    resetDownstream();
    setOrders([]);
    fetch(`/api/bom-hub-buyreq/order-info?bizUnit=${spec.BizUnit}&specSeq=${spec.SpecSeq}&inOutCheckYN=${inOut ? 1 : 0}`)
      .then((r) => r.json())
      .then((j) => (j.ok ? setOrders(j.data.rows) : setError(j.error)))
      .catch(() => setError('제품/수주정보 조회 실패'));
  }, []);

  // 자재생산BOM 집계 — 체크한 제품들을 한 번의 POST로. 응답은 최신 토큰만 반영(레이스 가드).
  const loadBom = useCallback((spec, checkedOrders, f) => {
    if (!spec || checkedOrders.length === 0) return;
    const seq = ++bomReqSeq.current;
    setLoading(true); setError(null);
    fetch('/api/bom-hub-buyreq/bom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bizUnit: spec.BizUnit,
        orders: checkedOrders.map((o) => ({
          specSeq: o.SpecSeq, modelSeq: o.ModelSeq, serialNo: o.SerialNo,
          orderInfoSeq: o.OrderInfoSeq, prodPlanSeq: o.ProdPlanSeq || 0,
        })),
        poYn: f.poYn, poStatus: f.poStatus, isStop: f.isStop, poChk: f.poChk,
      }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (seq !== bomReqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) { setBomRows(j.data.rows); setMeta(j.meta); } else { setError(j.error); }
      })
      .catch(() => { if (seq !== bomReqSeq.current) return; setError('자재생산BOM 조회 실패'); })
      .finally(() => { if (seq !== bomReqSeq.current) return; setLoading(false); });
  }, []);

  const onBizUnit = (v) => { resetDownstream(); setBizUnit(v); setSelectedSpec(null); setOrders([]); };
  const onSpec = (spec) => { setSelectedSpec(spec); loadOrders(spec, inOutCheckYN); };
  const onInOut = (v) => { setInOutCheckYN(v); if (selectedSpec) loadOrders(selectedSpec, v); };
  const onFilters = (f) => { setFilters(f); invalidateBom(); }; // 필터 변경 → 표시 집계 무효화(선택은 유지)

  // 다중선택 토글 (불변 — 매 변경 새 Set)
  const onToggle = useCallback((orderInfoSeq) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderInfoSeq)) next.delete(orderInfoSeq); else next.add(orderInfoSeq);
      return next;
    });
  }, []);
  const onToggleAll = useCallback((checked) => {
    setSelectedIds(checked ? new Set(orders.map((o) => o.OrderInfoSeq)) : new Set());
  }, [orders]);

  // 툴바 조회(제품목록 재조회) / 자재생산PBOM조회(체크 제품 집계)
  const onQuery = () => { if (selectedSpec) loadOrders(selectedSpec, inOutCheckYN); };
  const onAggregate = () => {
    const checked = orders.filter((o) => selectedIds.has(o.OrderInfoSeq));
    loadBom(selectedSpec, checked, filters);
  };
  const anyShipped = orders.some((o) => selectedIds.has(o.OrderInfoSeq) && o.DvDate); // 출하완료 포함 안내

  return (
    <>
      <Head><title>BOMHub 조회 - 일괄품의</title></Head>
      <div className={styles.layout}>
        <div className={styles.leftPane}>
          <FilterPanel
            specs={specs} bizUnit={bizUnit} onBizUnit={onBizUnit}
            selectedSpec={selectedSpec} onSpec={onSpec}
            inOutCheckYN={inOutCheckYN} onInOutCheckYN={onInOut}
            filters={filters} onFilters={onFilters} />
          <ProductGrid
            orders={orders} selectedIds={selectedIds}
            onToggle={onToggle} onToggleAll={onToggleAll} />
        </div>

        <div className={styles.rightPane}>
          <Toolbar
            onQuery={onQuery} canQuery={!!selectedSpec}
            onAggregate={onAggregate} canAggregate={selectedIds.size > 0}
            loading={loading} />
          {meta && bomRows && !loading && !error && (
            <div className={styles.metaLine}>
              총 {meta.rowCount.toLocaleString()}행 · 조회 {Math.round(meta.elapsedMs / 100) / 10}s · 선택 호기 {selectedIds.size}
              {anyShipped ? <span className={styles.shippedBadge}>출하 완료 제품 포함 (조회만 가능)</span> : null}
            </div>
          )}
          <BomGrid rows={bomRows} loading={loading} error={error} visibleCols={visibleCols} />
        </div>

        <ColumnPicker visibleCols={visibleCols} onChange={setVisibleCols} />
      </div>
    </>
  );
}

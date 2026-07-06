// /bom-hub — BOMHub조회-호기별 웹 조회 화면 (원본 FrmPDGroupStructureQMergeOne_evdm 재현, 조회 전용)
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import styles from './BomHub.module.css';
import { LeftPane, FilterBar } from './FilterPanel';
import BomGrid from './BomGrid';
import ColumnPicker from './ColumnPicker';
import RowDetailModal from './RowDetailModal';
import { PBOM_GRID_COLS, DEFAULT_GRID_KEYS } from '../../lib/bomHubCodes.mjs';

const DEFAULT_FILTERS = { poYn: false, isStop: false, poChk: false, poStatus: 2000279001 };
// Task 10 §B — 표시 컬럼 상태를 Set(visibleKeys)→순서 있는 배열(visibleCols)로 전환. v1은 더 이상 읽지 않고 삭제.
const VISIBLE_COLS_STORAGE_KEY_V1 = 'bomhub.visibleCols.v1';
const VISIBLE_COLS_STORAGE_KEY = 'bomhub.visibleCols.v2';

export default function BomHubPage() {
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(2); // 기본 FE
  const [selectedSpec, setSelectedSpec] = useState(null);
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [inOutCheckYN, setInOutCheckYN] = useState(true);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [bomRows, setBomRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [meta, setMeta] = useState(null);
  const [visibleCols, setVisibleCols] = useState(DEFAULT_GRID_KEYS); // Task 10 §B — 초기값=기본 10컬럼 (SSR-safe)
  const [detailRow, setDetailRow] = useState(null); // Task 10 §D — 행 클릭 세부창 대상 row (null=닫힘)
  const isFirstColsMount = useRef(true); // 마운트 직후 저장 useEffect가 복원 전 기본값으로 덮어쓰는 것 방지
  const bomReqSeq = useRef(0); // pbom 요청 시퀀스 토큰 — 늦게 도착한 이전 응답이 최신 상태를 덮어쓰는 레이스 방지

  // 표시 컬럼 선택 상태 복원 (localStorage — 새로고침 후 유지, GRID_COLS에 없는 저장 키는 무시)
  useEffect(() => {
    try {
      localStorage.removeItem(VISIBLE_COLS_STORAGE_KEY_V1); // Task 10 §B — 기존 v1 키는 더 이상 사용 안 함, 삭제
      const raw = localStorage.getItem(VISIBLE_COLS_STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr) || arr.length === 0) return;
      const validKeys = new Set(PBOM_GRID_COLS.map((c) => c.key));
      const filtered = arr.filter((k) => validKeys.has(k));
      if (filtered.length > 0) setVisibleCols(filtered);
    } catch { /* localStorage 접근 불가 시 기본값(DEFAULT_GRID_KEYS) 유지 */ }
  }, []);

  // 표시 컬럼 선택 상태 저장 (변경 시마다 v2 저장 — 단, 마운트 직후 첫 실행은 skip해 위 복원 effect와의 레이스 방지)
  useEffect(() => {
    if (isFirstColsMount.current) { isFirstColsMount.current = false; return; }
    try {
      localStorage.setItem(VISIBLE_COLS_STORAGE_KEY, JSON.stringify(visibleCols));
    } catch { /* ignore */ }
  }, [visibleCols]);

  // 하위 컨텍스트 일괄 리셋 — 진행 중 pbom 응답 무효화 포함
  const resetDownstream = () => {
    bomReqSeq.current += 1;
    setSelectedOrder(null);
    setBomRows(null);
    setMeta(null);
    setError(null);
    setLoading(false);
  };

  useEffect(() => {
    fetch('/api/bom-hub/spec-structures')
      .then((r) => r.json())
      .then((j) => (j.ok ? setSpecs(j.data.rows) : setError(j.error)))
      .catch(() => setError('사양구조 조회 실패'));
  }, []);

  const loadOrders = useCallback((specSeq, inOut) => {
    // 컨텍스트 변경 — 진행 중 pbom 응답 무효화 (고아 BOM 렌더 방지)
    resetDownstream();
    fetch(`/api/bom-hub/order-info?bizUnit=${bizUnit}&specSeq=${specSeq}&inOutCheckYN=${inOut ? 1 : 0}`)
      .then((r) => r.json())
      .then((j) => (j.ok ? setOrders(j.data.rows) : setError(j.error)))
      .catch(() => setError('생산계획 조회 실패'));
  }, [bizUnit]);

  const loadBom = useCallback((order, f) => {
    if (!order) return;
    const seq = ++bomReqSeq.current; // 이 요청의 토큰 — 응답 도착 시 최신 요청만 상태 반영
    setLoading(true); setError(null);
    const q = new URLSearchParams({
      bizUnit: String(order.BizUnit), specSeq: String(order.SpecSeq),
      modelSeq: String(order.ModelSeq), serialNo: order.SerialNo,
      orderInfoSeq: String(order.OrderInfoSeq), prodPlanSeq: String(order.ProdPlanSeq || 0),
      poYn: f.poYn ? '1' : '0', poStatus: String(f.poStatus),
      isStop: f.isStop ? '1' : '0', poChk: f.poChk ? '1' : '0',
    });
    fetch(`/api/bom-hub/pbom?${q}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== bomReqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) { setBomRows(j.data.rows); setMeta(j.meta); } else { setError(j.error); }
      })
      .catch(() => {
        if (seq !== bomReqSeq.current) return;
        setError('BOM 조회 실패');
      })
      .finally(() => {
        if (seq !== bomReqSeq.current) return;
        setLoading(false);
      });
  }, []);

  // 컨텍스트 변경 시 행 세부창 닫기 — 그리드는 새 결과로 바뀌는데 모달이 이전 행(stale)을 계속 표시하는 것 방지
  const onSpec = (specSeq) => { setDetailRow(null); setSelectedSpec(specSeq); loadOrders(specSeq, inOutCheckYN); };
  const onInOut = (v) => { setDetailRow(null); setInOutCheckYN(v); if (selectedSpec) loadOrders(selectedSpec, v); };
  const onOrder = (o) => { setDetailRow(null); setSelectedOrder(o); loadBom(o, filters); };
  const onFilters = (f) => { setDetailRow(null); setFilters(f); loadBom(selectedOrder, f); };
  const closeDetail = useCallback(() => setDetailRow(null), []); // 참조 안정화 — 모달 ESC 리스너 불필요 재등록 방지

  return (
    <>
      <Head><title>BOMHub 조회 - 호기별</title></Head>
      {/* Task 10 §C — layout 열 순서: 좌 패널 / 메인 / 우측 ColumnPicker (grid-template-columns: 320px 1fr auto) */}
      <div className={styles.layout}>
        <LeftPane specs={specs} bizUnit={bizUnit}
          onBizUnit={(v) => {
            // 컨텍스트 변경 — 진행 중 pbom 응답 무효화 (고아 BOM 렌더 방지) + 행 세부창 닫기 (stale 방지)
            setDetailRow(null);
            resetDownstream();
            setBizUnit(v); setSelectedSpec(null); setOrders([]);
          }}
          selectedSpec={selectedSpec} onSpec={onSpec}
          orders={orders} selectedOrder={selectedOrder} onOrder={onOrder}
          inOutCheckYN={inOutCheckYN} onInOutCheckYN={onInOut} />
        <div className={styles.rightPane}>
          <FilterBar filters={filters} onChange={onFilters} disabled={!selectedOrder || loading} />
          {meta && bomRows && !loading && !error && (
            <div>총 {meta.rowCount.toLocaleString()}행 · 조회 {Math.round(meta.elapsedMs / 100) / 10}s
              {selectedOrder ? ` · ${selectedOrder.ModelName}/${selectedOrder.SerialNo}` : ''}
              {selectedOrder?.DvDate ? <span className={styles.shippedBadge}>출하 완료된 제품 (조회만 가능)</span> : null}</div>
          )}
          <BomGrid rows={bomRows} loading={loading} error={error} visibleCols={visibleCols} onRowClick={setDetailRow} />
        </div>
        <ColumnPicker visibleCols={visibleCols} onChange={setVisibleCols} />
      </div>
      <RowDetailModal row={detailRow} onClose={closeDetail} />
    </>
  );
}

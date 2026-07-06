// /bom-hub — BOMHub조회-호기별 웹 조회 화면 (원본 FrmPDGroupStructureQMergeOne_evdm 재현, 조회 전용)
import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import styles from './BomHub.module.css';
import { LeftPane, FilterBar } from './FilterPanel';
import BomGrid from './BomGrid';

const DEFAULT_FILTERS = { poYn: false, isStop: false, poChk: false, poStatus: 2000279001 };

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

  useEffect(() => {
    fetch('/api/bom-hub/spec-structures')
      .then((r) => r.json())
      .then((j) => (j.ok ? setSpecs(j.data.rows) : setError(j.error)))
      .catch(() => setError('사양구조 조회 실패'));
  }, []);

  const loadOrders = useCallback((specSeq, inOut) => {
    setSelectedOrder(null); setBomRows(null); setError(null);
    fetch(`/api/bom-hub/order-info?bizUnit=${bizUnit}&specSeq=${specSeq}&inOutCheckYN=${inOut ? 1 : 0}`)
      .then((r) => r.json())
      .then((j) => (j.ok ? setOrders(j.data.rows) : setError(j.error)))
      .catch(() => setError('생산계획 조회 실패'));
  }, [bizUnit]);

  const loadBom = useCallback((order, f) => {
    if (!order) return;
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
        if (j.ok) { setBomRows(j.data.rows); setMeta(j.meta); } else { setError(j.error); }
      })
      .catch(() => setError('BOM 조회 실패'))
      .finally(() => setLoading(false));
  }, []);

  const onSpec = (specSeq) => { setSelectedSpec(specSeq); loadOrders(specSeq, inOutCheckYN); };
  const onInOut = (v) => { setInOutCheckYN(v); if (selectedSpec) loadOrders(selectedSpec, v); };
  const onOrder = (o) => { setSelectedOrder(o); loadBom(o, filters); };
  const onFilters = (f) => { setFilters(f); loadBom(selectedOrder, f); };

  return (
    <>
      <Head><title>BOMHub 조회 - 호기별</title></Head>
      <div className={styles.layout}>
        <LeftPane specs={specs} bizUnit={bizUnit}
          onBizUnit={(v) => { setBizUnit(v); setSelectedSpec(null); setOrders([]); setBomRows(null); }}
          selectedSpec={selectedSpec} onSpec={onSpec}
          orders={orders} selectedOrder={selectedOrder} onOrder={onOrder}
          inOutCheckYN={inOutCheckYN} onInOutCheckYN={onInOut} />
        <div className={styles.rightPane}>
          <FilterBar filters={filters} onChange={onFilters} disabled={!selectedOrder || loading} />
          {meta && bomRows && !loading && (
            <div>총 {meta.rowCount.toLocaleString()}행 · 조회 {Math.round(meta.elapsedMs / 100) / 10}s
              {selectedOrder ? ` · ${selectedOrder.ModelName}/${selectedOrder.SerialNo}` : ''}</div>
          )}
          <BomGrid rows={bomRows} loading={loading} error={error} />
        </div>
      </div>
    </>
  );
}

// /bom-hub-mrp-sim — BOMHub MRP 시뮬레이션. 호기 다중선택 → 저장없는 자재 집계 조회.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import styles from './BomHubMrpSim.module.css';
import OrderPicker from './OrderPicker';
import SimResultGrid from './SimResultGrid';
import { DEFAULTS } from '../../lib/mrpCodes.mjs';

export default function BomHubMrpSimPage() {
  const [combos, setCombos] = useState({ bizUnits: [], specs: [] });
  const [bizUnit, setBizUnit] = useState(DEFAULTS.bizUnit);
  const [specSeq, setSpecSeq] = useState(DEFAULTS.specSeq);
  const [orders, setOrders] = useState(null);
  const [checked, setChecked] = useState(new Set()); // OrderInfoSeq
  const [simRows, setSimRows] = useState(null);
  const [loading, setLoading] = useState({ orders: false, sim: false });
  // 패널별 에러 분리 — 시뮬 실패가 정상 로드된 호기 목록을 지우지 않도록 (loading과 동일 패턴)
  const [error, setError] = useState({ orders: null, sim: null });
  const reqSeq = useRef(0);

  useEffect(() => { loadCodes(DEFAULTS.bizUnit); }, []);

  const loadCodes = (bu) => {
    fetch(`/api/bom-hub-mrp/codes?bizUnit=${bu}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) setCombos(j.data); else setError((e) => ({ ...e, orders: j.error })); })
      .catch(() => setError((e) => ({ ...e, orders: '코드 조회 실패' })));
  };

  const loadOrders = useCallback((bu, sp) => {
    const seq = ++reqSeq.current;
    setOrders(null); setChecked(new Set()); setSimRows(null); setError({ orders: null, sim: null });
    setLoading((l) => ({ ...l, orders: true }));
    fetch(`/api/bom-hub-mrp-sim/orders?bizUnit=${bu}&specSeq=${sp}`)
      .then((r) => r.json())
      .then((j) => { if (seq !== reqSeq.current) return; if (j.ok) setOrders(j.data.rows); else setError((e) => ({ ...e, orders: j.error })); })
      .catch(() => { if (seq === reqSeq.current) setError((e) => ({ ...e, orders: '호기 목록 조회 실패' })); })
      .finally(() => { if (seq === reqSeq.current) setLoading((l) => ({ ...l, orders: false })); });
  }, []);

  const onBiz = (v) => { setBizUnit(v); setSpecSeq(0); loadCodes(v); setOrders(null); setChecked(new Set()); setSimRows(null); setError({ orders: null, sim: null }); };
  const onSpec = (v) => { setSpecSeq(v); if (v) loadOrders(bizUnit, v); };

  const runSim = useCallback(() => {
    if (checked.size === 0 || !orders) return;
    const seq = ++reqSeq.current;
    const sel = orders.filter((o) => checked.has(o.OrderInfoSeq))
      .map((o) => ({ specSeq: o.SpecSeq, orderInfoSeq: o.OrderInfoSeq }));
    setSimRows(null); setError((e) => ({ ...e, sim: null })); setLoading((l) => ({ ...l, sim: true }));
    fetch('/api/bom-hub-mrp-sim/simulate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bizUnit, orders: sel }),
    })
      .then((r) => r.json())
      .then((j) => { if (seq !== reqSeq.current) return; if (j.ok) setSimRows(j.data.rows); else setError((e) => ({ ...e, sim: j.error })); })
      .catch(() => { if (seq === reqSeq.current) setError((e) => ({ ...e, sim: '시뮬레이션 실패' })); })
      .finally(() => { if (seq === reqSeq.current) setLoading((l) => ({ ...l, sim: false })); });
  }, [checked, orders, bizUnit]);

  return (
    <>
      <Head><title>BOMHub MRP 시뮬레이션</title></Head>
      <div className={styles.layout}>
        <div className={styles.filterBar}>
          <label>사업부문</label>
          <select value={bizUnit} onChange={(e) => onBiz(Number(e.target.value))}>
            {combos.bizUnits.map((b) => <option key={b.BizUnit} value={b.BizUnit}>{b.BizUnitName}</option>)}
          </select>
          <label>사양구조</label>
          <select value={specSeq} onChange={(e) => onSpec(Number(e.target.value))}>
            <option value={0}>— 선택 —</option>
            {combos.specs.map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
          </select>
          <span className={styles.note}>※ 출고예정 미반영(계획단계 시뮬) — 발주권고량은 현재고+입고예정 기준</span>
        </div>
        <div className={styles.panes}>
          <div className={styles.pane}>
            <div className={styles.paneTitle}>호기 목록{orders ? ` (${orders.length})` : ''} — 다중 선택</div>
            <div className={styles.paneBody}>
              <OrderPicker rows={orders} checked={checked} onChecked={setChecked}
                loading={loading.orders} error={error.orders} />
            </div>
          </div>
          <div className={styles.runBar}>
            <span>선택 {checked.size}개 호기</span>
            <button className={styles.primaryBtn} disabled={checked.size === 0 || loading.sim} onClick={runSim}>
              {loading.sim ? '계산 중…' : '시뮬레이션 실행'}
            </button>
          </div>
          <div className={styles.pane}>
            <div className={styles.paneTitle}>MRP 시뮬레이션 결과{simRows ? ` (${simRows.length} 자재)` : ''}</div>
            <div className={styles.paneBody}>
              <SimResultGrid rows={simRows} loading={loading.sim} error={error.sim} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

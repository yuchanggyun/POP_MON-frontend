// /bom-hub-mrp-sim — BOMHub MRP 시뮬레이션. 호기 다중선택 → 저장없는 자재 집계 조회.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import styles from './BomHubMrpSim.module.css';
import OrderPicker from './OrderPicker';
import SimResultGrid from './SimResultGrid';
import HistoryPanel from './HistoryPanel';
import { DEFAULTS } from '../../lib/mrpCodes.mjs';

const fmtDt = (v) => { const d = new Date(v); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function BomHubMrpSimPage() {
  const [combos, setCombos] = useState({ bizUnits: [], specs: [] });
  const [bizUnit, setBizUnit] = useState(DEFAULTS.bizUnit);
  const [specSeq, setSpecSeq] = useState(DEFAULTS.specSeq);
  const [calcMode, setCalcMode] = useState(1); // 1=총소요 기준, 2=진행반영 기준
  const [orders, setOrders] = useState(null);
  const [checked, setChecked] = useState(new Set()); // OrderInfoSeq
  const [simRows, setSimRows] = useState(null);
  const [loading, setLoading] = useState({ orders: false, sim: false });
  // 패널별 에러 분리 — 시뮬 실패가 정상 로드된 호기 목록을 지우지 않도록 (loading과 동일 패턴)
  const [error, setError] = useState({ orders: null, sim: null });
  // 이력 UX 상태 — hist(목록 패널), snap(로드된 스냅샷 header|null), saveInfo(직전 실행 자동저장|null)
  const [hist, setHist] = useState({ open: false, items: null, loading: false, error: null });
  const [snap, setSnap] = useState(null);
  const [saveInfo, setSaveInfo] = useState(null);
  const [resultMode, setResultMode] = useState(null); // 현재 표시 중인 결과가 산출된 모드(1|2) — calcMode 토글(다음 실행 의도)과 별개
  const reqSeq = useRef(0); // 결과 패널 쓰기(loadOrders/runSim/loadSnap) 공용 가드 — 최신 액션 승
  const histSeq = useRef(0); // 이력 목록 조회 전용 가드 — orders/sim 가드와 독립(교차 무효화 방지)

  useEffect(() => { loadCodes(DEFAULTS.bizUnit); }, []);

  const loadCodes = (bu) => {
    fetch(`/api/bom-hub-mrp/codes?bizUnit=${bu}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) setCombos(j.data); else setError((e) => ({ ...e, orders: j.error })); })
      .catch(() => setError((e) => ({ ...e, orders: '코드 조회 실패' })));
  };

  const loadOrders = useCallback((bu, sp) => {
    const seq = ++reqSeq.current;
    setOrders(null); setChecked(new Set()); setSimRows(null); setResultMode(null); setError({ orders: null, sim: null });
    setLoading((l) => ({ ...l, orders: true }));
    fetch(`/api/bom-hub-mrp-sim/orders?bizUnit=${bu}&specSeq=${sp}`)
      .then((r) => r.json())
      .then((j) => { if (seq !== reqSeq.current) return; if (j.ok) setOrders(j.data.rows); else setError((e) => ({ ...e, orders: j.error })); })
      .catch(() => { if (seq === reqSeq.current) setError((e) => ({ ...e, orders: '호기 목록 조회 실패' })); })
      .finally(() => { if (seq === reqSeq.current) setLoading((l) => ({ ...l, orders: false, sim: false })); });
  }, []);

  const onBiz = (v) => { setBizUnit(v); setSpecSeq(0); loadCodes(v); setOrders(null); setChecked(new Set()); setSimRows(null); setError({ orders: null, sim: null }); setSnap(null); setSaveInfo(null); setResultMode(null); setHist({ open: false, items: null, loading: false, error: null }); };
  const onSpec = (v) => { setSpecSeq(v); setSnap(null); setSaveInfo(null); setResultMode(null); setHist({ open: false, items: null, loading: false, error: null }); if (v) loadOrders(bizUnit, v); };

  const runSim = useCallback(() => {
    if (checked.size === 0 || !orders) return;
    const seq = ++reqSeq.current;
    const sel = orders.filter((o) => checked.has(o.OrderInfoSeq))
      .map((o) => ({ specSeq: o.SpecSeq, orderInfoSeq: o.OrderInfoSeq, serialNo: o.SerialNo, modelName: o.ModelName, qty: o.Qty }));
    const specName = combos.specs.find((s) => Number(s.SpecSeq) === Number(specSeq))?.SpecName ?? null;
    setSimRows(null); setError((e) => ({ ...e, sim: null })); setLoading((l) => ({ ...l, sim: true }));
    fetch('/api/bom-hub-mrp-sim/simulate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bizUnit, specName, orders: sel, calcMode }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return;
        if (j.ok) {
          setSimRows(j.data.rows);
          setSnap(null);
          setResultMode(j.meta?.calcMode === 2 ? 2 : 1);
          setSaveInfo(j.meta?.simLogSeq ? { simLogSeq: j.meta.simLogSeq, archived: '0', memo: '' } : null);
        } else setError((e) => ({ ...e, sim: j.error }));
      })
      .catch(() => { if (seq === reqSeq.current) setError((e) => ({ ...e, sim: '시뮬레이션 실패' })); })
      .finally(() => { if (seq === reqSeq.current) setLoading((l) => ({ ...l, sim: false })); });
  }, [checked, orders, bizUnit, specSeq, combos, calcMode]);

  // 이력 목록 조회(전체 이력 — bizUnit/specSeq 필터 미적용) — histSeq 독립 가드
  const loadHistList = useCallback(() => {
    const seq = ++histSeq.current;
    setHist((h) => ({ ...h, loading: true, error: null }));
    fetch('/api/bom-hub-mrp-sim/history?limit=50')
      .then((r) => r.json())
      .then((j) => {
        if (seq !== histSeq.current) return;
        if (j.ok) setHist((h) => ({ ...h, items: j.data.rows, loading: false }));
        else setHist((h) => ({ ...h, items: [], error: j.error || '이력 조회 실패', loading: false }));
      })
      .catch(() => { if (seq === histSeq.current) setHist((h) => ({ ...h, error: '이력 조회 실패', loading: false })); });
  }, []);

  const toggleHist = useCallback(() => {
    const willOpen = !hist.open;
    setHist((h) => ({ ...h, open: willOpen, error: null }));
    if (willOpen) loadHistList();
  }, [hist.open, loadHistList]);

  // 스냅샷 로드 — 결과 그리드에 과거 실행 결과 표시. 호기 선택(checked)은 불변. reqSeq 공용 가드.
  // loadSnap이 결과 패널의 최신-승자가 되면 진행중이던 runSim의 finally는 가드에 막혀 loading.sim을 못 내리므로
  // 여기서 명시적으로 종료 — 스냅샷 rows 스피너 가림/실행버튼 고착 방지.
  const loadSnap = useCallback((id) => {
    const seq = ++reqSeq.current;
    setError((e) => ({ ...e, sim: null }));
    fetch(`/api/bom-hub-mrp-sim/history/${id}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return;
        if (j.ok) {
          setSimRows(j.data.rows);
          setSnap(j.data.header);
          setResultMode(j.data.header?.CalcMode === '2' ? 2 : 1);
          setSaveInfo(null);
          setHist((h) => ({ ...h, open: false }));
        } else {
          setHist((h) => ({ ...h, error: j.code === 'NOT_FOUND' ? '삭제되었거나 존재하지 않는 이력입니다' : (j.error || '이력 조회 실패') }));
        }
      })
      .catch(() => { if (seq === reqSeq.current) setHist((h) => ({ ...h, error: '이력 조회 실패' })); })
      .finally(() => { if (seq === reqSeq.current) setLoading((l) => ({ ...l, sim: false })); });
  }, []);

  const delSnap = useCallback((id) => {
    if (!window.confirm(`이력 #${id} 을(를) 삭제하시겠습니까?`)) return;
    fetch(`/api/bom-hub-mrp-sim/history/${id}`, { method: 'DELETE' })
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          // 로드된 스냅샷을 삭제한 경우 배지+rows 함께 정리 — 삭제된 결과가 배지 없이 잔존하지 않도록
          if (snap && snap.SimLogSeq === id) { setSnap(null); setSimRows(null); setResultMode(null); }
          loadHistList();
        }
        else if (j.gated) setHist((h) => ({ ...h, error: '쓰기 비활성(게이트 OFF)' }));
        else setHist((h) => ({ ...h, error: j.error || '삭제 실패' }));
      })
      .catch(() => setHist((h) => ({ ...h, error: '삭제 실패' })));
  }, [loadHistList, snap]);

  const archive = useCallback(() => {
    if (!saveInfo) return;
    const id = saveInfo.simLogSeq;
    fetch(`/api/bom-hub-mrp-sim/history/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: '1', memo: saveInfo.memo || '' }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setSaveInfo((s) => (s ? { ...s, archived: '1', msg: null } : s));
        else if (j.gated) setSaveInfo((s) => (s ? { ...s, msg: '쓰기 비활성(게이트 OFF)' } : s));
        else setSaveInfo((s) => (s ? { ...s, msg: j.error || '보관 실패' } : s));
      })
      .catch(() => setSaveInfo((s) => (s ? { ...s, msg: '보관 실패' } : s)));
  }, [saveInfo]);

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
          <span className={styles.modeToggle}>
            <button data-on={calcMode === 1 ? '1' : '0'} onClick={() => { setCalcMode(1); }}>총소요 기준</button>
            <button data-on={calcMode === 2 ? '1' : '0'} onClick={() => { setCalcMode(2); }}>진행반영 기준</button>
          </span>
          <span className={styles.stockNote}>※ 여러 호기는 함께 선택해야 공유 재고가 정확히 반영됩니다(개별 반복 시 재고 중복 계상)</span>
          <span className={styles.note}>※ 출고예정 미반영(계획단계 시뮬) — 발주권고량은 현재고+입고예정 기준</span>
          <button className={styles.histBtn} data-on={hist.open ? '1' : '0'} onClick={toggleHist}>이력</button>
        </div>
        <div className={styles.panes}>
          <div className={styles.pane}>
            <div className={styles.paneTitle}>{hist.open ? '시뮬 이력' : `호기 목록${orders ? ` (${orders.length})` : ''} — 다중 선택 (전체선택 시 사양구조 전체)`}</div>
            <div className={styles.paneBody}>
              {hist.open
                ? <HistoryPanel items={hist.items} loading={hist.loading} error={hist.error} onLoad={loadSnap} onDelete={delSnap} />
                : <OrderPicker rows={orders} checked={checked} onChecked={setChecked}
                    loading={loading.orders} error={error.orders} />}
            </div>
          </div>
          <div className={styles.runBar}>
            <span>선택 {checked.size}개 호기</span>
            <button className={styles.primaryBtn} disabled={checked.size === 0 || loading.sim} onClick={runSim}>
              {loading.sim ? '계산 중…' : '시뮬레이션 실행'}
            </button>
          </div>
          <div className={styles.pane}>
            <div className={styles.paneTitle}>
              <span>MRP 시뮬레이션 결과{simRows ? ` (${simRows.length} 자재)` : ''}</span>
              {resultMode ? <span className={styles.badgeMode}>{resultMode === 2 ? '진행반영 기준' : '총소요 기준'} 결과</span> : null}
              {snap && <span className={styles.badgeSnap}>📌 스냅샷 (실행: {fmtDt(snap.RunDate)}, 호기 {snap.OrderCount}개)</span>}
              {saveInfo && (saveInfo.archived === '1'
                ? <span className={styles.badgeKeep}>보관됨</span>
                : (
                  <>
                    <span className={styles.badgeTemp}>이력 #{saveInfo.simLogSeq} 자동저장</span>
                    <input className={styles.memoInput} placeholder="메모(선택)" value={saveInfo.memo || ''}
                      onChange={(e) => setSaveInfo((s) => (s ? { ...s, memo: e.target.value } : s))} />
                    <button className={styles.smallBtn} onClick={archive}>보관</button>
                  </>
                ))}
              {saveInfo?.msg && <span className={styles.note}>{saveInfo.msg}</span>}
            </div>
            <div className={styles.paneBody}>
              <SimResultGrid rows={simRows} loading={loading.sim} error={error.sim} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

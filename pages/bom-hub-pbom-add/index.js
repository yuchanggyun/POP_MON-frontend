// 화면5 BOMHub-생산BOM추가_EVDM (2003503) — `/bom-hub-pbom-add`
//
// 사업부문 → 사양구조(m1) → 수주정보(m2a) → **생산BOM 63열(m3)** → 행 클릭 → 추가대상(m16)
// ⛔ 원본의 저장(생산BOM 추가 실행)은 웹에 없다 — SP 미등재.
//
// ★ W7/화면6·2 육안 교훈 반영: "0건"과 "미선택"을 다른 문구로 · 숨은 상호작용에 안내 · 빈 상태 설명
import { useCallback, useMemo, useState } from 'react';
import styles from './PbomAdd.module.css';
import {
  PBOM_COLUMNS, ORDERINFO_COLUMNS, PO_STATUS, visibleColumns, fmtNum, fmtYmd, trimFlag,
} from '../../lib/bomHubPbomAddCodes.mjs';

async function getJson(url) {
  const r = await fetch(url);
  const b = await r.json();
  if (!b.ok) throw new Error(b.error || '조회 실패');
  return b;
}

const PO_STATUS_OPTIONS = [
  { v: PO_STATUS.none, label: '선택안함 (전체)' },
  { v: PO_STATUS.poReqPending, label: '구매요청 미진행' },
  { v: PO_STATUS.poAppPending, label: '구매품의 미진행' },
];

export default function PbomAddPage() {
  const [bizUnit, setBizUnit] = useState('');
  const [specSeq, setSpecSeq] = useState('');
  const [orderInfoSeq, setOrderInfoSeq] = useState('');
  const [poStatus, setPoStatus] = useState(String(PO_STATUS.none));

  const [specs, setSpecs] = useState([]);
  const [orderInfos, setOrderInfos] = useState([]);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [meta, setMeta] = useState(null);
  const [add, setAdd] = useState(null);
  const [showKeys, setShowKeys] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const cols = useMemo(() => visibleColumns(PBOM_COLUMNS, showKeys), [showKeys]);
  const oiCols = useMemo(() => visibleColumns(ORDERINFO_COLUMNS, false), []);
  const reset = () => { setRows([]); setSummary(null); setMeta(null); setAdd(null); };

  const loadSpecs = useCallback(async (bu) => {
    setErr(''); setBusy('specs');
    try {
      const b = await getJson(`/api/bom-hub-pbom-add/specs?BizUnit=${encodeURIComponent(bu)}`);
      setSpecs(b.data.rows); setSpecSeq(''); setOrderInfos([]); setOrderInfoSeq(''); reset();
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const loadOrderInfos = useCallback(async (bu, ss) => {
    setErr(''); setBusy('orders');
    try {
      const b = await getJson(`/api/bom-hub-pbom-add/order-infos?BizUnit=${bu}&SpecSeq=${ss}`);
      setOrderInfos(b.data.rows); setOrderInfoSeq(''); reset();
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const loadPbom = useCallback(async () => {
    setErr(''); setBusy('pbom'); setAdd(null);
    try {
      const oi = orderInfos.find((o) => String(o.OrderInfoSeq) === String(orderInfoSeq)) || {};
      const qs = new URLSearchParams({
        BizUnit: bizUnit, SpecSeq: specSeq, OrderInfoSeq: orderInfoSeq,
        ModelSeq: oi.ModelSeq ?? 0, SerialNo: oi.SerialNo ?? '', POStatus: poStatus,
      });
      const b = await getJson(`/api/bom-hub-pbom-add/pbom?${qs}`);
      setRows(b.data.rows); setSummary(b.data.summary); setMeta(b.meta);
    } catch (e) { setErr(e.message); reset(); } finally { setBusy(''); }
  }, [bizUnit, specSeq, orderInfoSeq, poStatus, orderInfos]);

  const loadAdd = useCallback(async (row) => {
    if (!row?.BomOrderSeq) return;
    setErr(''); setBusy('add');
    try {
      const oi = orderInfos.find((o) => String(o.OrderInfoSeq) === String(orderInfoSeq)) || {};
      const qs = new URLSearchParams({
        BizUnit: bizUnit, SpecSeq: specSeq, OrderInfoSeq: orderInfoSeq,
        ModelSeq: oi.ModelSeq ?? 0, SerialNo: oi.SerialNo ?? '',
        BomOrderSeq: row.BomOrderSeq, BomOrderSerl: row.BomOrderSerl ?? 0,
      });
      const b = await getJson(`/api/bom-hub-pbom-add/add-candidates?${qs}`);
      setAdd({ key: `${row.BomOrderSeq}|${row.BomOrderSerl}`, itemNo: row.ItemNo, rows: b.data.rows, cols: b.meta.columns });
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, [bizUnit, specSeq, orderInfoSeq, orderInfos]);

  const canQuery = bizUnit && specSeq && orderInfoSeq;

  const cell = (row, c) => {
    const v = row?.[c.field];
    if (c.type === 'num') return fmtNum(v);
    if (c.type === 'ymd') return fmtYmd(v);
    if (c.type === 'flag') return trimFlag(v) === '1' ? '✔' : '';
    return v ?? '';
  };

  const selectedOi = orderInfos.find((o) => String(o.OrderInfoSeq) === String(orderInfoSeq));

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>BOMHub 생산BOM추가</h1>
        <span className={styles.pgm}>2003503</span>
        <span className={styles.readonly}>조회 전용</span>
      </header>

      <section className={styles.filters}>
        <label>
          <span>사업부문</span>
          <input type="number" value={bizUnit} placeholder="예: 2"
            onChange={(e) => setBizUnit(e.target.value)}
            onBlur={(e) => e.target.value && loadSpecs(e.target.value)} />
        </label>

        <label>
          <span>사양구조</span>
          <select value={specSeq} disabled={!specs.length}
            onChange={(e) => { setSpecSeq(e.target.value); if (e.target.value) loadOrderInfos(bizUnit, e.target.value); }}>
            <option value="">
              {specs.length ? '선택하세요'
                : busy === 'specs' ? '불러오는 중…'
                  : bizUnit ? '해당 사업부문에 사양구조 0건' : '사업부문을 먼저 입력'}
            </option>
            {specs.map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
          </select>
        </label>

        <label className={styles.wide}>
          <span>수주정보</span>
          <select value={orderInfoSeq} disabled={!orderInfos.length}
            onChange={(e) => setOrderInfoSeq(e.target.value)}>
            <option value="">
              {orderInfos.length ? `선택하세요 (${orderInfos.length}건)`
                : busy === 'orders' ? '불러오는 중…'
                  : specSeq ? '이 사양구조에 수주정보 0건' : '사양구조를 먼저 선택'}
            </option>
            {orderInfos.map((o) => (
              <option key={o.OrderInfoSeq} value={o.OrderInfoSeq}>
                {[o.ModelName, o.SerialNo, o.SalesArea].filter(Boolean).join(' / ')}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>구매진행</span>
          <select value={poStatus} onChange={(e) => setPoStatus(e.target.value)}>
            {PO_STATUS_OPTIONS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
          </select>
        </label>

        <button className={styles.primary} disabled={!canQuery || !!busy} onClick={loadPbom}>
          {busy === 'pbom' ? '조회 중… (최대 120초)' : '조회'}
        </button>
      </section>

      {!canQuery && (
        <p className={styles.hint}>
          사업부문 → 사양구조 → 수주정보를 차례로 선택하세요.
          원본 SP 가 세 키를 <code>= @param</code> 으로 걸어 <b>하나라도 빠지면 0행</b>이 됩니다.
        </p>
      )}

      {canQuery && !meta && !busy && !err && (
        <p className={styles.hint}>
          조회 조건이 준비됐습니다 — <b>조회</b>를 누르세요.
          이 화면은 원본 기준 <b>약 9초</b>가 걸립니다(6,703행 실측).
        </p>
      )}

      {busy === 'pbom' && <p className={styles.hint}>생산BOM 을 전개하는 중입니다. <b>9초 내외</b> 걸립니다…</p>}

      {err && <p className={styles.error}>{err}</p>}

      {selectedOi && (
        <div className={styles.oiCard}>
          {oiCols.map((c) => <span key={c.field}><em>{c.title}</em>{cell(selectedOi, c) || '—'}</span>)}
        </div>
      )}

      {summary && (
        <div className={styles.summary}>
          <span><em>자재 품목</em><b>{fmtNum(summary.itemCount)}</b></span>
          <span><em>구매</em><b>{fmtNum(summary.purchase)}</b></span>
          <span><em>생산</em><b>{fmtNum(summary.produce)}</b></span>
          <span className={summary.stopped ? styles.warnNum : undefined}>
            <em>구매중단</em><b>{fmtNum(summary.stopped)}</b>
          </span>
        </div>
      )}

      {meta && (
        <div className={styles.metaBar}>
          <span><b>{fmtNum(meta.rowCount)}</b>행</span>
          {meta.truncated && (
            <span className={styles.warn}>전체 {fmtNum(meta.totalRowCount)}행 중 상위 {fmtNum(meta.cap)}행만 표시</span>
          )}
          <span>{cols.length}열</span>
          <span>{(meta.elapsedMs / 1000).toFixed(1)}초</span>
          <span className={styles.hintInline}>행을 <b>클릭</b>하면 추가대상 상세</span>
          <label className={styles.keyToggle}>
            <input type="checkbox" checked={showKeys} onChange={(e) => setShowKeys(e.target.checked)} />
            내부키 표시 ({PBOM_COLUMNS.length - cols.length}열 숨김)
          </label>
        </div>
      )}

      {meta && rows.length === 0 && (
        <p className={styles.hint}>
          조건은 유효하나 <b>결과가 0행</b>입니다 — 이 수주에 생산BOM 이 전개되지 않았거나
          「구매진행」 필터에 걸린 항목이 없습니다.
        </p>
      )}

      {rows.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr>{cols.map((c) => <th key={c.field}>{c.title}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => {
                const key = `${r.BomOrderSeq}|${r.BomOrderSerl}`;
                return (
                  <tr key={`${key}-${i}`}
                    className={[add?.key === key ? styles.sel : '', trimFlag(r.IsStop) === '1' ? styles.stop : ''].filter(Boolean).join(' ') || undefined}
                    onClick={() => loadAdd(r)}>
                    {cols.map((c) => (
                      <td key={c.field} className={c.type === 'num' ? styles.num : undefined}>{cell(r, c)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {add && (
        <div className={styles.addPanel}>
          <h2>추가대상 — {add.itemNo} <span className={styles.pgm}>{add.rows.length}행</span></h2>
          {add.rows.length === 0
            ? <p className={styles.hint}>이 항목에 <b>추가 대상이 없습니다</b>.</p>
            : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead><tr>{add.cols.slice(0, 16).map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>
                    {add.rows.slice(0, 200).map((r, i) => (
                      <tr key={i}>{add.cols.slice(0, 16).map((c) => <td key={c}>{r[c] ?? ''}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      )}
    </div>
  );
}

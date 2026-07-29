// 화면6 BOMHub조회-자재생산BOM 원가조회_EVDM (2003496) — `/bom-hub-pbom-cost`
//
// 흐름: 사업부문 → 사양구조(m1) → 수주정보(m2a) → **원가 본체(m3, 16열)**
// 원본 그리드 3시트(161/168/1019)를 그대로 재현한다. 저장·삭제는 웹에 없다.
//
// ★ W7(PBOM출고요청) 육안 검증에서 나온 UX 결함 3유형을 처음부터 반영했다:
//   ① "0건"과 "미선택"을 다른 문구로   ② 숨은 상호작용에 안내   ③ 빈 상태의 이유를 화면이 설명
// 근거: docs/bomhub-basic-web/probes/screen_2003496.md
import { useCallback, useMemo, useState } from 'react';
import styles from './PbomCost.module.css';
import {
  COST_COLUMNS, ORDERINFO_COLUMNS, visibleColumns, fmtNum, fmtYmd, trimFlag, stockState,
} from '../../lib/bomHubPbomCostCodes.mjs';

const j = (...xs) => xs.filter(Boolean).join(' ');

async function getJson(url) {
  const r = await fetch(url);
  const b = await r.json();
  if (!b.ok) throw new Error(b.error || '조회 실패');
  return b;
}

export default function PbomCostPage() {
  const [bizUnit, setBizUnit] = useState('');
  const [specSeq, setSpecSeq] = useState('');
  const [orderInfoSeq, setOrderInfoSeq] = useState('');

  const [specs, setSpecs] = useState([]);
  const [orderInfos, setOrderInfos] = useState([]);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [meta, setMeta] = useState(null);
  const [showKeys, setShowKeys] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const costCols = useMemo(() => visibleColumns(COST_COLUMNS, showKeys), [showKeys]);
  const oiCols = useMemo(() => visibleColumns(ORDERINFO_COLUMNS, false), []);

  const loadSpecs = useCallback(async (bu) => {
    setErr(''); setBusy('specs');
    try {
      const b = await getJson(`/api/bom-hub-pbom-cost/specs?BizUnit=${encodeURIComponent(bu)}`);
      setSpecs(b.data.rows);
      setSpecSeq(''); setOrderInfos([]); setOrderInfoSeq('');
      setRows([]); setSummary(null); setMeta(null);
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const loadOrderInfos = useCallback(async (bu, ss) => {
    setErr(''); setBusy('orders');
    try {
      const b = await getJson(`/api/bom-hub-pbom-cost/order-infos?BizUnit=${bu}&SpecSeq=${ss}`);
      setOrderInfos(b.data.rows);
      setOrderInfoSeq('');
      setRows([]); setSummary(null); setMeta(null);
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const loadCost = useCallback(async () => {
    setErr(''); setBusy('cost');
    try {
      const oi = orderInfos.find((o) => String(o.OrderInfoSeq) === String(orderInfoSeq)) || {};
      const qs = new URLSearchParams({
        BizUnit: bizUnit, SpecSeq: specSeq, OrderInfoSeq: orderInfoSeq,
        ModelSeq: oi.ModelSeq ?? 0, SerialNo: oi.SerialNo ?? '',
      });
      const b = await getJson(`/api/bom-hub-pbom-cost/cost?${qs}`);
      setRows(b.data.rows); setSummary(b.data.summary); setMeta(b.meta);
    } catch (e) { setErr(e.message); setRows([]); setSummary(null); setMeta(null); }
    finally { setBusy(''); }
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
        <h1>자재생산BOM 원가조회</h1>
        <span className={styles.pgm}>2003496</span>
        <span className={styles.readonly}>조회 전용</span>
      </header>

      <section className={styles.filters}>
        <label>
          <span>사업부문</span>
          <input
            type="number" value={bizUnit} placeholder="예: 2"
            onChange={(e) => setBizUnit(e.target.value)}
            onBlur={(e) => e.target.value && loadSpecs(e.target.value)}
          />
        </label>

        <label>
          <span>사양구조</span>
          <select
            value={specSeq}
            disabled={!specs.length}
            onChange={(e) => {
              setSpecSeq(e.target.value);
              if (e.target.value) loadOrderInfos(bizUnit, e.target.value);
            }}
          >
            {/* 3상태 구분 — W7 에서 "0건"과 "미선택"이 같은 문구여서 사용자가 막힌 사례가 있었다 */}
            <option value="">
              {specs.length ? '선택하세요'
                : busy === 'specs' ? '불러오는 중…'
                  : bizUnit ? '해당 사업부문에 사양구조 0건'
                    : '사업부문을 먼저 입력'}
            </option>
            {specs.map((s) => (
              <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>
            ))}
          </select>
        </label>

        <label className={styles.wide}>
          <span>수주정보</span>
          <select
            value={orderInfoSeq}
            disabled={!orderInfos.length}
            onChange={(e) => setOrderInfoSeq(e.target.value)}
          >
            <option value="">
              {orderInfos.length ? `선택하세요 (${orderInfos.length}건)`
                : busy === 'orders' ? '불러오는 중…'
                  : specSeq ? '이 사양구조에 수주정보 0건'
                    : '사양구조를 먼저 선택'}
            </option>
            {orderInfos.map((o) => (
              <option key={o.OrderInfoSeq} value={o.OrderInfoSeq}>
                {[o.ModelName, o.SerialNo, o.SalesArea].filter(Boolean).join(' / ')}
              </option>
            ))}
          </select>
        </label>

        <button className={styles.primary} disabled={!canQuery || !!busy} onClick={loadCost}>
          {busy === 'cost' ? '조회 중… (최대 90초)' : '조회'}
        </button>
      </section>

      {!canQuery && (
        <p className={styles.hint}>
          사업부문 → 사양구조 → 수주정보를 차례로 선택하세요.
          원본 SP 가 <code>BizUnit</code>·<code>SpecSeq</code>·<code>OrderInfoSeq</code> 세 키를 전부
          <code>= @param</code> 으로 걸어 <b>하나라도 빠지면 결과가 0행</b>이 됩니다.
        </p>
      )}

      {canQuery && !meta && !busy && !err && (
        <p className={styles.hint}>
          조회 조건이 준비됐습니다 — <b>조회</b>를 누르세요.
          이 화면은 원본 기준 <b>약 8초</b>가 걸립니다(1,972행 실측). 조건을 바꿔도 크게 빨라지지 않습니다.
        </p>
      )}

      {busy === 'cost' && (
        <p className={styles.hint}>원가를 계산하는 중입니다. 원본 SP 특성상 <b>8초 내외</b> 걸립니다…</p>
      )}

      {err && <p className={styles.error}>{err}</p>}

      {selectedOi && (
        <div className={styles.oiCard}>
          {oiCols.map((c) => (
            <span key={c.field}><em>{c.title}</em>{cell(selectedOi, c) || '—'}</span>
          ))}
        </div>
      )}

      {summary && (
        <div className={styles.summary}>
          <span><em>자재 품목</em><b>{fmtNum(summary.itemCount)}</b></span>
          <span><em>구매금액 합계</em><b>{fmtNum(Math.round(summary.purAmt))}</b></span>
          <span><em>생산투입원가 합계</em><b>{fmtNum(Math.round(summary.inOutPrice))}</b></span>
          <span className={summary.shortage ? styles.warnNum : undefined}>
            <em>재고 부족 품목</em><b>{fmtNum(summary.shortage)}</b>
          </span>
          {/* 재고 정보가 없는 행을 부족으로 세지 않는다 — 세면 3.1배 부풀려진다(실측).
              대신 몇 건이 미상인지 함께 보여야 "부족이 적다"는 오해도 막을 수 있다. */}
          {summary.stockUnknown > 0 && (
            <span><em>재고 정보 없음</em><b>{fmtNum(summary.stockUnknown)}</b></span>
          )}
        </div>
      )}

      {meta && (
        <div className={styles.metaBar}>
          <span><b>{fmtNum(meta.rowCount)}</b>행</span>
          {meta.truncated && (
            <span className={styles.warn}>
              전체 {fmtNum(meta.totalRowCount)}행 중 상위 {fmtNum(meta.cap)}행만 표시
            </span>
          )}
          <span>{costCols.length}열</span>
          <span>{(meta.elapsedMs / 1000).toFixed(1)}초</span>
          <span className={styles.hintInline}>원본 SP 정렬이 결정적이라 웹은 재정렬하지 않습니다</span>
          <label className={styles.keyToggle}>
            <input type="checkbox" checked={showKeys} onChange={(e) => setShowKeys(e.target.checked)} />
            내부키 표시
          </label>
        </div>
      )}

      {meta && rows.length === 0 && (
        <p className={styles.hint}>
          조건은 유효하나 <b>결과가 0행</b>입니다 — 이 수주에 생산BOM 이 아직 전개되지 않았을 수 있습니다.
        </p>
      )}

      {rows.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>{costCols.map((c) => <th key={c.field}>{c.title}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.ItemSeq}-${i}`} className={stockState(r) === 'short' ? styles.short : undefined}>
                  {costCols.map((c) => (
                    <td key={c.field} className={c.type === 'num' ? styles.num : undefined}>{cell(r, c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

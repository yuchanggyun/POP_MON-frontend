// BOMHub PBOM출고요청 — 2화면 통합 (variant 전환)
//   2003664 FrmPDGroupStructurePBOMMatOut_evdm     → std
//   2003699 FrmPDGroupStructurePBOMMatOut_CP_evdm  → cp
//
// ★ 조회 전용이다. 원본에도 저장 메서드가 0건이다.
//   원본의 [자재출고요청] 점프(→2002642)는 쓰기 화면이라 W7 범위에서 제외했다.
//
// ★ 컬럼은 정적 하드코딩이 아니라 **meta.columns 런타임 기준**으로 렌더한다.
//   SP 가 개정되면 조용히 깨지는 것을 막기 위함이다(2003774 선례).
import { useCallback, useMemo, useState } from 'react';
import Head from 'next/head';
import {
  VARIANT_KEYS, VARIANTS, pbomColumnsFor, rowState, fmtNum, fmtYmd, trimFlag,
} from '../../lib/bomHubPbomMatOutCodes.mjs';
import styles from './PbomMatOut.module.css';

const j = (...a) => a.filter(Boolean).join(' ');

async function getJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || body?.ok === false) {
    throw new Error(body?.error || `요청 실패 (HTTP ${r.status})`);
  }
  return body;
}

export default function PbomMatOutPage() {
  const [variant, setVariant] = useState('std');
  const [bizUnit, setBizUnit] = useState('');
  const [specSeq, setSpecSeq] = useState('');
  const [orderInfoSeq, setOrderInfoSeq] = useState('');
  const [workOrderSeq, setWorkOrderSeq] = useState('');
  const [inOutOnly, setInOutOnly] = useState(true); // 원본 DefaultValue='1'

  const [specs, setSpecs] = useState([]);
  const [orderInfos, setOrderInfos] = useState([]);
  const [workOrders, setWorkOrders] = useState([]);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [history, setHistory] = useState(null);
  const [showKeys, setShowKeys] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const cols = useMemo(() => {
    const defs = pbomColumnsFor(variant);
    const live = meta?.columns;
    // 런타임 컬럼이 오면 그 순서를 따르되, 정의에 있는 메타(title/type/hidden)를 붙인다.
    if (!Array.isArray(live) || !live.length) return defs;
    const byField = new Map(defs.map((d) => [d.field, d]));
    return live.map((f) => byField.get(f) || { field: f, title: f });
  }, [variant, meta]);

  const visibleCols = useMemo(
    () => cols.filter((c) => showKeys || !c.hidden),
    [cols, showKeys],
  );

  const loadSpecs = useCallback(async (bu) => {
    setErr(''); setBusy('specs');
    try {
      const b = await getJson(`/api/bom-hub-pbom-matout/specs?BizUnit=${encodeURIComponent(bu)}`);
      setSpecs(b.data.rows);
      setSpecSeq(''); setOrderInfos([]); setOrderInfoSeq('');
      setRows([]); setWorkOrders([]); setMeta(null); setHistory(null);
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const loadOrderInfos = useCallback(async (bu, ss, onlyOpen) => {
    setErr(''); setBusy('orders');
    try {
      const qs = new URLSearchParams({
        BizUnit: bu, SpecSeq: ss, InOutCheckYN: onlyOpen ? '1' : '0',
      });
      const b = await getJson(`/api/bom-hub-pbom-matout/order-infos?${qs}`);
      setOrderInfos(b.data.rows);
      setOrderInfoSeq('');
      setRows([]); setWorkOrders([]); setMeta(null); setHistory(null);
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const loadPbom = useCallback(async (wo) => {
    setErr(''); setBusy('pbom'); setHistory(null);
    try {
      const qs = new URLSearchParams({
        BizUnit: bizUnit, SpecSeq: specSeq, OrderInfoSeq: orderInfoSeq,
      });
      if (wo) qs.set('WorkOrderSeq', wo);
      const b = await getJson(`/api/bom-hub-pbom-matout/${variant}/pbom?${qs}`);
      setWorkOrders(b.data.workOrders);
      setRows(b.data.rows);
      setMeta(b.meta);
    } catch (e) { setErr(e.message); setRows([]); setMeta(null); } finally { setBusy(''); }
  }, [variant, bizUnit, specSeq, orderInfoSeq]);

  const loadHistory = useCallback(async (row) => {
    if (!row?.BomOrderSeq || !row?.BomOrderSerl) return;
    setErr(''); setBusy('hist');
    try {
      const qs = new URLSearchParams({
        BomOrderSeq: row.BomOrderSeq, BomOrderSerl: row.BomOrderSerl,
      });
      const b = await getJson(`/api/bom-hub-pbom-matout/out-history?${qs}`);
      setHistory({ key: `${row.BomOrderSeq}-${row.BomOrderSerl}`, itemNo: row.ItemNo, ...b.data });
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const canQuery = bizUnit && specSeq && orderInfoSeq;

  const cell = (row, c) => {
    const v = row?.[c.field];
    if (c.type === 'num') return fmtNum(v);
    if (c.type === 'ymd') return fmtYmd(v);
    if (c.type === 'flag') return trimFlag(v) === '1' ? '✔' : '';
    return v ?? '';
  };

  return (
    <div className={styles.page}>
      <Head><title>BOMHub PBOM출고요청</title></Head>

      <header className={styles.header}>
        <h1>BOMHub PBOM출고요청</h1>
        <div className={styles.variantTabs}>
          {VARIANT_KEYS.map((k) => (
            <button
              key={k}
              className={j(styles.tab, variant === k && styles.tabOn)}
              onClick={() => {
                setVariant(k);
                setRows([]); setWorkOrders([]); setMeta(null); setHistory(null);
              }}
            >
              {VARIANTS[k].label}
              <span className={styles.pgm}>{VARIANTS[k].pgmSeq}</span>
            </button>
          ))}
        </div>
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
              if (e.target.value) loadOrderInfos(bizUnit, e.target.value, inOutOnly);
            }}
          >
            <option value="">{specs.length ? '선택하세요' : '사업부문을 먼저 입력'}</option>
            {specs.map((s) => (
              <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>
            ))}
          </select>
        </label>

        <label className={styles.check}>
          <input
            type="checkbox" checked={inOutOnly}
            onChange={(e) => {
              setInOutOnly(e.target.checked);
              if (specSeq) loadOrderInfos(bizUnit, specSeq, e.target.checked);
            }}
          />
          <span>출하완료제외</span>
          <em className={styles.hintInline}>원본 기본값</em>
        </label>

        <label className={styles.wide}>
          <span>수주정보</span>
          <select
            value={orderInfoSeq}
            disabled={!orderInfos.length}
            onChange={(e) => setOrderInfoSeq(e.target.value)}
          >
            {/* 🔴 3상태를 구분한다. 초판은 "0건"과 "아직 미선택"이 같은 문구여서
                사용자가 막힌 이유를 알 수 없었다(육안 검증에서 적발).
                실제로 BizUnit=2/SpecSeq=2002215 는 기본값(출하완료제외 ON)이면 0건,
                해제하면 24건이다 — 안내가 없으면 화면이 고장난 것처럼 보인다. */}
            <option value="">
              {orderInfos.length ? `선택하세요 (${orderInfos.length}건)`
                : busy === 'orders' ? '불러오는 중…'
                  : specSeq ? '조건에 맞는 수주정보 0건 — 「출하완료제외」를 해제해 보세요'
                    : '사양구조를 먼저 선택'}
            </option>
            {orderInfos.map((o) => (
              <option key={o.OrderInfoSeq} value={o.OrderInfoSeq}>
                {[o.ModelName, o.SerialNo, o.SalesArea].filter(Boolean).join(' / ')}
              </option>
            ))}
          </select>
        </label>

        <button
          className={styles.primary}
          disabled={!canQuery || !!busy}
          onClick={() => { setWorkOrderSeq(''); loadPbom(''); }}
        >
          {busy === 'pbom' ? '조회 중…' : '조회'}
        </button>
      </section>

      {!canQuery && (
        <p className={styles.hint}>
          사업부문 → 사양구조 → 수주정보를 차례로 선택하세요.
          이 화면은 세 조건이 <b>모두</b> 지정돼야 조회됩니다 — 원본 SP 가 세 키를 전부
          <code>= @param</code> 으로 걸어 하나라도 빠지면 결과가 0행이 되기 때문입니다.
        </p>
      )}

      {/* 조건은 다 찼는데 결과가 없는 상태 — ①아직 한 번도 조회 안 함 ②화면(variant) 전환으로 초기화됨.
          둘 다 사용자가 할 일은 「조회」다. 초판은 이 구간에 아무 문구가 없어, 탭을 바꾸면
          결과가 이유 없이 사라진 것처럼 보였다(육안 검증에서 적발). */}
      {canQuery && !meta && !busy && !err && (
        <p className={styles.hint}>
          조회 조건이 준비됐습니다 — <b>조회</b>를 누르세요.
          화면(STD/CP)을 전환하면 결과가 초기화됩니다 — 두 화면은 호출 SP와 컬럼 구성이 다릅니다.
        </p>
      )}

      {err && <p className={styles.error}>{err}</p>}

      {meta && (
        <div className={styles.metaBar}>
          <span><b>{fmtNum(meta.rowCount)}</b>행</span>
          {meta.truncated && (
            <span className={styles.warn}>
              전체 {fmtNum(meta.totalRowCount)}행 중 상위 {fmtNum(meta.cap)}행만 표시
            </span>
          )}
          <span>{meta.columns?.length}열</span>
          <span>{(meta.elapsedMs / 1000).toFixed(1)}초</span>
          <span className={styles.variantTag}>{meta.variant}</span>
          {/* 이력은 행 더블클릭이 유일한 진입점인데 화면 어디에도 안내가 없었다(육안 검증에서 적발).
              기능이 있어도 발견할 수 없으면 없는 것과 같다. */}
          <span className={styles.hintInline}>행을 <b>더블클릭</b>하면 출고요청·출고 이력</span>
          <label className={styles.keyToggle}>
            <input type="checkbox" checked={showKeys} onChange={(e) => setShowKeys(e.target.checked)} />
            내부키 표시
          </label>
        </div>
      )}

      {workOrders.length > 0 && (
        <section className={styles.woBar}>
          <span className={styles.woLabel}>작업지시</span>
          {workOrders.map((w, i) => (
            <button
              key={`${w.WorkOrderSeq}-${i}`}
              className={j(styles.woChip, String(workOrderSeq) === String(w.WorkOrderSeq ?? '') && styles.woOn)}
              onClick={() => { setWorkOrderSeq(w.WorkOrderSeq ?? ''); loadPbom(w.WorkOrderSeq ?? ''); }}
            >
              {w.WorkOrderNo || '전체'}
              {w.ProcName ? <em>{w.ProcName}</em> : null}
            </button>
          ))}
        </section>
      )}

      {rows.length > 0 && (
        <div className={styles.gridWrap}>
          <table className={styles.grid}>
            <thead>
              <tr>
                <th className={styles.stCol}>상태</th>
                {visibleCols.map((c) => (
                  <th key={c.field} className={j(c.type === 'num' && styles.num)}>{c.title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const st = rowState(r);
                const key = `${r.BomOrderSeq}-${r.BomOrderSerl}`;
                return (
                  <tr
                    key={`${key}-${i}`}
                    style={st.color ? { background: st.color } : undefined}
                    className={j(history?.key === key && styles.sel)}
                    onDoubleClick={() => loadHistory(r)}
                    title="더블클릭하면 출고요청/출고 이력을 봅니다"
                  >
                    <td className={styles.stCol}><span className={styles.badge}>{st.label}</span></td>
                    {visibleCols.map((c) => (
                      <td key={c.field} className={j(c.type === 'num' && styles.num)}>{cell(r, c)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {history && (
        <section className={styles.hist}>
          <h2>이력 — {history.itemNo}</h2>
          <div className={styles.histCols}>
            <div>
              <h3>자재출고요청 ({history.outReqHistory.length})</h3>
              {history.outReqHistory.length ? (
                <table className={styles.mini}>
                  <thead><tr><th>요청번호</th><th>요청일자</th><th>부서</th><th>요청자</th></tr></thead>
                  <tbody>
                    {history.outReqHistory.map((h, i) => (
                      <tr key={i}><td>{h.OutReqNo}</td><td>{fmtYmd(h.ReqDate)}</td><td>{h.DeptName}</td><td>{h.EmpName}</td></tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className={styles.empty}>이력이 없습니다</p>}
            </div>
            <div>
              <h3>자재출고 ({history.matOutHistory.length})</h3>
              {history.matOutHistory.length ? (
                <table className={styles.mini}>
                  <thead><tr><th>출고번호</th><th>출고일자</th><th>출고자</th></tr></thead>
                  <tbody>
                    {history.matOutHistory.map((h, i) => (
                      <tr key={i}><td>{h.MatOutNo}</td><td>{fmtYmd(h.MatOutDate)}</td><td>{h.MatOutEmpName}</td></tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className={styles.empty}>이력이 없습니다</p>}
            </div>
          </div>
        </section>
      )}

      {meta && rows.length === 0 && !err && (
        <p className={styles.hint}>조회 결과가 없습니다.</p>
      )}
    </div>
  );
}

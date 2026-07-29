// 화면2 BOMHub-파트북관리_EVDM (2003520) — `/bom-hub-partbook`
//
// 4단 계층: 사업부문 → 사양구조(m1) → 수주정보(m2a) → 파트북(m3a) → 행 드릴 → 파트북 Sub(m4)
// 첨부파일(m3b)은 파트북과 함께 조회한다.
// ⛔ 원본의 저장·삭제·파일업로드는 웹에 없다(SP 미등재).
//
// ★ W7 육안 검증 교훈 반영: "0건"과 "미선택"을 다른 문구로 · 숨은 상호작용에 안내 · 빈 상태 설명
import { useCallback, useMemo, useState } from 'react';
import styles from './PartBook.module.css';
import {
  PARTBOOK_COLUMNS, PARTBOOK_SUB_COLUMNS, ORDERINFO_COLUMNS,
  visibleColumns, fmtNum, fmtYmd, trimFlag,
} from '../../lib/bomHubPartBookCodes.mjs';

async function getJson(url) {
  const r = await fetch(url);
  const b = await r.json();
  if (!b.ok) throw new Error(b.error || '조회 실패');
  return b;
}

export default function PartBookPage() {
  const [bizUnit, setBizUnit] = useState('');
  const [specSeq, setSpecSeq] = useState('');
  const [orderInfoSeq, setOrderInfoSeq] = useState('');

  const [specs, setSpecs] = useState([]);
  const [orderInfos, setOrderInfos] = useState([]);
  const [rows, setRows] = useState([]);
  const [files, setFiles] = useState([]);
  const [meta, setMeta] = useState(null);
  const [sub, setSub] = useState(null);
  const [showKeys, setShowKeys] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const cols = useMemo(() => visibleColumns(PARTBOOK_COLUMNS, showKeys), [showKeys]);
  const subCols = useMemo(() => visibleColumns(PARTBOOK_SUB_COLUMNS, showKeys), [showKeys]);
  const oiCols = useMemo(() => visibleColumns(ORDERINFO_COLUMNS, false), []);

  const reset = () => { setRows([]); setFiles([]); setMeta(null); setSub(null); };

  const loadSpecs = useCallback(async (bu) => {
    setErr(''); setBusy('specs');
    try {
      const b = await getJson(`/api/bom-hub-partbook/specs?BizUnit=${encodeURIComponent(bu)}`);
      setSpecs(b.data.rows); setSpecSeq(''); setOrderInfos([]); setOrderInfoSeq(''); reset();
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const loadOrderInfos = useCallback(async (bu, ss) => {
    setErr(''); setBusy('orders');
    try {
      const b = await getJson(`/api/bom-hub-partbook/order-infos?BizUnit=${bu}&SpecSeq=${ss}`);
      setOrderInfos(b.data.rows); setOrderInfoSeq(''); reset();
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const loadPartBook = useCallback(async () => {
    setErr(''); setBusy('pb'); setSub(null);
    try {
      const oi = orderInfos.find((o) => String(o.OrderInfoSeq) === String(orderInfoSeq)) || {};
      const qs = new URLSearchParams({
        BizUnit: bizUnit, OrderInfoSeq: orderInfoSeq,
        ModelSeq: oi.ModelSeq ?? 0, SerialNo: oi.SerialNo ?? '',
      });
      const b = await getJson(`/api/bom-hub-partbook/partbook?${qs}`);
      setRows(b.data.rows); setMeta(b.meta);
      // 첨부파일은 SpecSeq 까지 필요하다 — 실패해도 본체 조회는 유지한다
      try {
        const f = await getJson(`/api/bom-hub-partbook/files?BizUnit=${bizUnit}&OrderInfoSeq=${orderInfoSeq}&SpecSeq=${specSeq}`);
        setFiles(f.data.rows);
      } catch { setFiles([]); }
    } catch (e) { setErr(e.message); reset(); } finally { setBusy(''); }
  }, [bizUnit, specSeq, orderInfoSeq, orderInfos]);

  const loadSub = useCallback(async (row) => {
    if (!row?.ItemNo || !row?.FigNo) return;
    setErr(''); setBusy('sub');
    try {
      const qs = new URLSearchParams({ BizUnit: bizUnit, ItemNo: row.ItemNo, FigNo: row.FigNo });
      const b = await getJson(`/api/bom-hub-partbook/sub?${qs}`);
      setSub({ key: `${row.FigNo}|${row.ItemNo}`, itemNo: row.ItemNo, figNo: row.FigNo, rows: b.data.rows });
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, [bizUnit]);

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
        <h1>BOMHub 파트북관리</h1>
        <span className={styles.pgm}>2003520</span>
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

        <button className={styles.primary} disabled={!canQuery || !!busy} onClick={loadPartBook}>
          {busy === 'pb' ? '조회 중…' : '조회'}
        </button>
      </section>

      {!canQuery && (
        <p className={styles.hint}>
          사업부문 → 사양구조 → 수주정보를 차례로 선택하세요.
          파트북은 <b>수주(제작호기) 단위</b>로 관리됩니다.
        </p>
      )}

      {canQuery && !meta && !busy && !err && (
        <p className={styles.hint}>조회 조건이 준비됐습니다 — <b>조회</b>를 누르세요.</p>
      )}

      {err && <p className={styles.error}>{err}</p>}

      {selectedOi && (
        <div className={styles.oiCard}>
          {oiCols.map((c) => <span key={c.field}><em>{c.title}</em>{cell(selectedOi, c) || '—'}</span>)}
        </div>
      )}

      {files.length > 0 && (
        <div className={styles.fileBar}>
          <em>첨부파일 {files.length}건</em>
          {files.slice(0, 8).map((f, i) => (
            <span key={i}>{f.FileName || f.OrgFileName || f.Title || `파일${i + 1}`}</span>
          ))}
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
          <span className={styles.hintInline}>행을 <b>클릭</b>하면 하위 구성품(Sub)</span>
          <label className={styles.keyToggle}>
            <input type="checkbox" checked={showKeys} onChange={(e) => setShowKeys(e.target.checked)} />
            내부키 표시
          </label>
        </div>
      )}

      {meta && rows.length === 0 && (
        <p className={styles.hint}>조건은 유효하나 <b>파트북이 0건</b>입니다 — 이 수주에 아직 파트북이 등록되지 않았습니다.</p>
      )}

      {rows.length > 0 && (
        <div className={styles.split}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr>{cols.map((c) => <th key={c.field}>{c.title}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const key = `${r.FigNo}|${r.ItemNo}`;
                  return (
                    <tr key={`${key}-${i}`} className={sub?.key === key ? styles.sel : undefined}
                      onClick={() => loadSub(r)}>
                      {cols.map((c) => (
                        <td key={c.field} className={c.type === 'num' ? styles.num : undefined}>{cell(r, c)}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={styles.subPanel}>
            {!sub && <p className={styles.hint}>파트북 행을 클릭하면 하위 구성품이 여기 표시됩니다.</p>}
            {sub && (
              <>
                <h2>하위 구성품 — {sub.itemNo} <span className={styles.pgm}>Fig {sub.figNo}</span></h2>
                {sub.rows.length === 0
                  ? <p className={styles.hint}>이 품번에 등록된 하위 구성품이 <b>없습니다</b>.</p>
                  : (
                    <div className={styles.tableWrap}>
                      <table className={styles.table}>
                        <thead><tr>{subCols.map((c) => <th key={c.field}>{c.title}</th>)}</tr></thead>
                        <tbody>
                          {sub.rows.map((r, i) => (
                            <tr key={i}>
                              {subCols.map((c) => (
                                <td key={c.field} className={c.type === 'num' ? styles.num : undefined}>{cell(r, c)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

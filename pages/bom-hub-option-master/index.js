// 화면10 BOMHub_사양옵션마스터 입력_EVDM (2003488) — `/bom-hub-option-master`
//
// 사업부문 → 사양구조(m1) → 사양구조 상세(SS1) → 행 클릭 → 옵션마스터(SS2)
// 🔴 형제 화면(2003489·2003490)과 달리 **조회 경로에 쓰기 SP 가 없다** — 그래서 조회 전환이 가능하다.
// ⛔ 원본의 저장·삭제는 웹에 없다.
import { useCallback, useMemo, useState } from 'react';
import styles from './OptionMaster.module.css';
import {
  STRUCTURE_COLUMNS, OPTION_COLUMNS, visibleColumns, trimFlag,
} from '../../lib/bomHubOptionMasterCodes.mjs';

async function getJson(url) {
  const r = await fetch(url);
  const b = await r.json();
  if (!b.ok) throw new Error(b.error || '조회 실패');
  return b;
}

export default function OptionMasterPage() {
  const [bizUnit, setBizUnit] = useState('');
  const [specSeq, setSpecSeq] = useState('');
  const [specs, setSpecs] = useState([]);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [opt, setOpt] = useState(null);
  const [showKeys, setShowKeys] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const cols = useMemo(() => visibleColumns(STRUCTURE_COLUMNS, showKeys), [showKeys]);
  const optCols = useMemo(() => visibleColumns(OPTION_COLUMNS, showKeys), [showKeys]);

  const loadSpecs = useCallback(async (bu) => {
    setErr(''); setBusy('specs');
    try {
      const b = await getJson(`/api/bom-hub-option-master/specs?BizUnit=${encodeURIComponent(bu)}`);
      setSpecs(b.data.rows); setSpecSeq(''); setRows([]); setMeta(null); setOpt(null);
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const loadStructure = useCallback(async (ss) => {
    setErr(''); setBusy('st'); setOpt(null);
    try {
      const b = await getJson(`/api/bom-hub-option-master/structure?BizUnit=${bizUnit}&SpecSeq=${ss}`);
      setRows(b.data.rows); setMeta(b.meta);
    } catch (e) { setErr(e.message); setRows([]); setMeta(null); } finally { setBusy(''); }
  }, [bizUnit]);

  const loadOptions = useCallback(async (row) => {
    if (!row?.SpecSeq || !row?.SpecSerl) return;
    setErr(''); setBusy('opt');
    try {
      const b = await getJson(`/api/bom-hub-option-master/options?SpecSeq=${row.SpecSeq}&SpecSerl=${row.SpecSerl}`);
      setOpt({ key: `${row.SpecSeq}|${row.SpecSerl}`, name: row.SpecDetailName || row.SpecDetailNameK, rows: b.data.rows });
    } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }, []);

  const cell = (row, c) => {
    const v = row?.[c.field];
    if (c.type === 'flag') return trimFlag(v) === '1' ? '✔' : '';
    return v ?? '';
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>BOMHub 사양옵션마스터</h1>
        <span className={styles.pgm}>2003488</span>
        <span className={styles.readonly}>조회 전용</span>
      </header>

      <section className={styles.filters}>
        <label>
          <span>사업부문</span>
          <input type="number" value={bizUnit} placeholder="예: 2"
            onChange={(e) => setBizUnit(e.target.value)}
            onBlur={(e) => e.target.value && loadSpecs(e.target.value)} />
        </label>
        <label className={styles.wide}>
          <span>사양구조</span>
          <select value={specSeq} disabled={!specs.length}
            onChange={(e) => { setSpecSeq(e.target.value); if (e.target.value) loadStructure(e.target.value); }}>
            <option value="">
              {specs.length ? '선택하세요'
                : busy === 'specs' ? '불러오는 중…'
                  : bizUnit ? '해당 사업부문에 사양구조 0건' : '사업부문을 먼저 입력'}
            </option>
            {specs.map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
          </select>
        </label>
        {busy === 'st' && <span className={styles.hintInline}>조회 중…</span>}
      </section>

      {!specSeq && (
        <p className={styles.hint}>
          사업부문을 입력하고 사양구조를 선택하면 <b>사양 상세</b>가 조회됩니다.
          상세 행을 클릭하면 그 사양에 걸린 <b>옵션마스터</b>를 볼 수 있습니다.
        </p>
      )}

      {err && <p className={styles.error}>{err}</p>}

      {meta && (
        <div className={styles.metaBar}>
          <span><b>{meta.rowCount}</b>행</span>
          <span>{cols.length}열</span>
          <span>{(meta.elapsedMs / 1000).toFixed(1)}초</span>
          <span className={styles.hintInline}>행을 <b>클릭</b>하면 옵션마스터</span>
          <label className={styles.keyToggle}>
            <input type="checkbox" checked={showKeys} onChange={(e) => setShowKeys(e.target.checked)} />
            내부키 표시
          </label>
        </div>
      )}

      {meta && rows.length === 0 && (
        <p className={styles.hint}>이 사양구조에 등록된 <b>상세가 0건</b>입니다.</p>
      )}

      {rows.length > 0 && (
        <div className={styles.split}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr>{cols.map((c) => <th key={c.field}>{c.title}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const key = `${r.SpecSeq}|${r.SpecSerl}`;
                  return (
                    <tr key={`${key}-${i}`} className={opt?.key === key ? styles.sel : undefined}
                      onClick={() => loadOptions(r)}>
                      {cols.map((c) => <td key={c.field}>{cell(r, c)}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={styles.optPanel}>
            {!opt && <p className={styles.hint}>사양 상세 행을 클릭하면 옵션마스터가 여기 표시됩니다.</p>}
            {opt && (
              <>
                <h2>옵션마스터 — {opt.name} <span className={styles.pgm}>{opt.rows.length}건</span></h2>
                {opt.rows.length === 0
                  ? <p className={styles.hint}>이 사양에 등록된 <b>옵션이 없습니다</b>.</p>
                  : (
                    <div className={styles.tableWrap}>
                      <table className={styles.table}>
                        <thead><tr>{optCols.map((c) => <th key={c.field}>{c.title}</th>)}</tr></thead>
                        <tbody>
                          {opt.rows.map((r, i) => (
                            <tr key={i}>{optCols.map((c) => <td key={c.field}>{cell(r, c)}</td>)}</tr>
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

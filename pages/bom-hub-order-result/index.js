// /bom-hub-order-result — 수주실적조회(클램프, 원본 화면 2003686 FrmPDGroupStructureOrderInfoResult_AT_evdm) 웹 재현.
// 조회 전용(READ-ONLY). 사양 선택 + 기준일(FDate)로 -3~+3개월 × 4구분(영업예량/생산계획수량/외주입고수량/판매수량)
// 피벗을 조회한다. 원본 SP가 출력 컬럼을 매 호출 동적으로 만들기 때문에 그리드는 meta.columns를 그대로 렌더한다
// (하드코딩 컬럼 목록 금지 — lib/bomHubOrderResult.mjs 헤더 주석 참조).
import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import styles from './BomHubOrderResult.module.css';

function todayYmd() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}
function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : String(v);
}

export default function BomHubOrderResultPage() {
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(null);
  const [specSeq, setSpecSeq] = useState(null);
  const [fDate, setFDate] = useState(todayYmd());
  const [result, setResult] = useState(null); // { rows, meta }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch('/api/bom-hub-query/spec-structures')
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) return setError(j.error);
        setSpecs(j.data.rows);
        if (j.data.rows.length > 0) setBizUnit(j.data.rows[0].BizUnit);
      })
      .catch(() => setError('사양구조 조회 실패'));
  }, []);

  const bizUnits = useMemo(
    () => [...new Map(specs.map((s) => [s.BizUnit, s.BizUnitName])).entries()],
    [specs],
  );
  const specRows = useMemo(
    () => specs.filter((s) => s.BizUnit === bizUnit),
    [specs, bizUnit],
  );

  const onQuery = () => {
    if (!bizUnit || !specSeq || !/^\d{8}$/.test(fDate)) {
      setError('사업부문/사양/기준일(8자리)을 모두 지정하세요');
      return;
    }
    setLoading(true); setError(null);
    const q = new URLSearchParams({ bizUnit: String(bizUnit), specSeq: String(specSeq), fDate });
    fetch(`/api/bom-hub-order-result/list?${q}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setResult({ rows: j.data.rows, meta: j.meta });
        else { setError(j.error); setResult(null); }
      })
      .catch(() => { setError('조회 실패'); setResult(null); })
      .finally(() => setLoading(false));
  };

  return (
    <>
      <Head><title>BOMHub 수주실적조회</title></Head>
      <div className={styles.layout}>
        <div className={styles.filterBar}>
          <label>사업부문{' '}
            <select value={bizUnit ?? ''} onChange={(e) => { setBizUnit(Number(e.target.value)); setSpecSeq(null); setResult(null); }}>
              {bizUnits.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>
          <label>사양{' '}
            <select value={specSeq ?? ''} onChange={(e) => { setSpecSeq(Number(e.target.value) || null); setResult(null); }}>
              <option value="">선택</option>
              {specRows.map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
            </select>
          </label>
          <label>기준일{' '}
            <input type="date"
              value={`${fDate.slice(0, 4)}-${fDate.slice(4, 6)}-${fDate.slice(6, 8)}`}
              onChange={(e) => setFDate(e.target.value.replaceAll('-', ''))} />
          </label>
          <button type="button" onClick={onQuery} disabled={!bizUnit || !specSeq || loading}>조회</button>
        </div>

        {error && <div className={styles.error}>{error}</div>}
        {loading && <div className={styles.loading}><span className={styles.spinner} /> 조회 중…</div>}

        {!loading && result && (
          <>
            <div className={styles.metaBar}>
              총 {result.meta.rowCount.toLocaleString()}행 · {result.meta.columns.length}열 ·
              {' '}조회 {Math.round(result.meta.elapsedMs / 100) / 10}s
            </div>
            {result.rows.length === 0 ? (
              <div className={styles.empty}>해당 조건의 실적 데이터가 없습니다</div>
            ) : (
              <div className={styles.gridWrap}>
                <table className={styles.grid}>
                  <thead>
                    <tr>
                      <th>제품품번</th>
                      <th>현재고</th>
                      {result.meta.columns.map((c) => <th key={c.key}>{c.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr key={r.ModelSeq}>
                        <td>{r.ModelName}</td>
                        <td className={styles.num}>{fmtNum(r.StockQty)}</td>
                        {result.meta.columns.map((c) => (
                          <td key={c.key} className={styles.num}>{fmtNum(r[c.key])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        {!loading && !result && !error && (
          <div className={styles.empty}>사업부문/사양/기준일을 선택하고 조회를 누르세요</div>
        )}
      </div>
    </>
  );
}

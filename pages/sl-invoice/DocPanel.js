// 단독 단건 조회 — 명세서번호(InvoiceSeq) 입력 → GET /doc?invoiceSeq= → 헤더(DOC_HEADER_COLS 정의 리스트)
// + 라인(DOC_ITEM_COLS 테이블). T1 §9 실측: 2002821엔 목록검색 SP가 없어 InvoiceSeq 단건 상세로딩만 가능.
// 미존재 seq는 API가 200 + {header:null, items:[]} → "해당 거래명세서 없음" 표시(조회 자체는 성공, 에러 아님).
//
// ★ 컬럼 접근은 반드시 DOC_*_COLS 순회 + row[c.key] — 키를 직접 타이핑하면 케이싱 함정(T5b 실측:
//   스키마 `TotVAT` vs 실출력 `TotVat`)에 재차 빠져 조용한 빈칸이 된다. 하드코딩 금지.
import { useEffect, useState } from 'react';
import styles from './SlInvoice.module.css';
import { DOC_HEADER_COLS, DOC_ITEM_COLS } from '../../lib/slInvoiceCodes.mjs';

// 조회 SP 중복 SELECT로 mssql이 배열로 준 셀 값은 마지막 스칼라로 접는다(buyreq collapseDup 교훈).
function fmtVal(v) {
  if (Array.isArray(v)) v = v[v.length - 1];
  if (v === null || v === undefined) return '';
  return String(v);
}

// autoSeq: 후속 태스크(T9 생성 성공 후)가 넘길 자동 조회 seq(양의 정수). 변경 시 해당 문서를 자동 로드.
// Number() 강제: 문자열 seq가 오면 Number.isInteger(string)이 항상 false라 가드가 조용히 no-op된다
// (pu-poreq Task 12 리뷰 Minor) — seqNum과 동일 패턴으로 Math.floor(Number()) 후 정수 가드.
export default function DocPanel({ autoSeq = null }) {
  const [invoiceSeq, setInvoiceSeq] = useState('');
  const [doc, setDoc] = useState(null);        // {header, items} | null(미조회)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [queriedSeq, setQueriedSeq] = useState(null); // 마지막으로 조회한 seq(없음 안내 표시용)

  const seqNum = Math.floor(Number(invoiceSeq));
  const canQuery = Number.isInteger(seqNum) && seqNum > 0 && !loading;

  // 공통 조회 — 수동(onQuery)/자동(autoSeq effect) 공유. seq는 양의 정수 가정(호출부 검증).
  const runQuery = (seq) => {
    setLoading(true); setError(null);
    fetch(`/api/sl-invoice/doc?invoiceSeq=${seq}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) { setDoc(j.data); setQueriedSeq(seq); }
        else { setError(j.error); setDoc(null); }
      })
      .catch(() => { setError('거래명세서 조회 실패'); setDoc(null); })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const seq = Math.floor(Number(autoSeq));
    if (!(Number.isInteger(seq) && seq > 0)) return;
    setInvoiceSeq(String(seq));
    runQuery(seq);
  }, [autoSeq]);

  const onQuery = () => { if (canQuery) runQuery(seqNum); };

  const onKeyDown = (e) => { if (e.key === 'Enter') onQuery(); };

  const header = doc?.header ?? null;
  const items = doc?.items ?? [];

  return (
    <div className={styles.docArea}>
      <div className={styles.docSearch}>
        <label className={styles.docLabel}>
          명세서번호(InvoiceSeq)
          <input type="number" min="1" step="1" value={invoiceSeq} placeholder="InvoiceSeq 입력"
                 onChange={(e) => setInvoiceSeq(e.target.value)} onKeyDown={onKeyDown} />
        </label>
        <button type="button" className={`${styles.toolbarBtn} ${styles.toolbarBtnPrimary}`}
                onClick={onQuery} disabled={!canQuery}>
          조회
        </button>
      </div>

      {error && <div className={styles.error}>{error}</div>}
      {loading && <div className={styles.loading}><span className={styles.spinner} /> 거래명세서 조회 중…</div>}

      {!loading && !error && doc && !header && (
        <div className={styles.empty}>해당 거래명세서 없음 (InvoiceSeq={queriedSeq})</div>
      )}

      {!loading && !error && header && (
        <>
          <div className={styles.docHeaderCard}>
            <div className={styles.docHeaderTitle}>거래명세서 헤더</div>
            <dl className={styles.docHeaderList}>
              {DOC_HEADER_COLS.map((c) => (
                <div key={c.key} className={styles.docHeaderItem}>
                  <dt>{c.label}</dt>
                  <dd>{fmtVal(header[c.key])}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className={styles.metaLine}>라인 {items.length.toLocaleString()}건</div>
          <div className={styles.gridWrap}>
            <table className={styles.grid}>
              <thead>
                <tr>{DOC_ITEM_COLS.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
              </thead>
              <tbody>
                {items.map((r, i) => (
                  <tr key={i}>
                    {DOC_ITEM_COLS.map((c) => <td key={c.key}>{fmtVal(r[c.key])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!loading && !error && !doc && (
        <div className={styles.empty}>명세서번호(InvoiceSeq)를 입력하고 [조회]를 누르세요</div>
      )}
    </div>
  );
}

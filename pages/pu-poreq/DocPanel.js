// 단독 단건 조회 — 요청번호(POReqSeq) 입력 → GET /doc?poReqSeq= → 헤더(DOC_HEADER_COLS 정의 리스트)
// + 라인(DOC_ITEM_COLS 테이블). probe §3 실측: 1125엔 목록검색 SP가 없어 POReqSeq 단건 상세로딩만 가능.
// 미존재 seq는 API가 200 + {header:null, items:[]} → "해당 구매요청 없음" 표시(조회 자체는 성공).
import { useEffect, useState } from 'react';
import styles from './PuPoReq.module.css';
import { DOC_HEADER_COLS, DOC_ITEM_COLS } from '../../lib/puPoReqCodes.mjs';

function fmtVal(v) {
  if (v === null || v === undefined) return '';
  return String(v);
}

// autoSeq: 생성 성공 후 index.js가 넘기는 자동 조회 seq(양의 정수). 변경 시 해당 문서를 자동 로드
// (생성→GET /doc 라이브 검증 겸함). 사용자 수동 조회와 동일 경로(runQuery)를 재사용한다.
export default function DocPanel({ autoSeq = null }) {
  const [poReqSeq, setPoReqSeq] = useState('');
  const [doc, setDoc] = useState(null);        // {header, items} | null(미조회)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [queriedSeq, setQueriedSeq] = useState(null); // 마지막으로 조회한 seq(없음 안내 표시용)

  const seqNum = Math.floor(Number(poReqSeq));
  const canQuery = Number.isInteger(seqNum) && seqNum > 0 && !loading;

  // 공통 조회 — 수동(onQuery)/자동(autoSeq effect) 공유. seq는 양의 정수 가정(호출부 검증).
  const runQuery = (seq) => {
    setLoading(true); setError(null);
    fetch(`/api/pu-poreq/doc?poReqSeq=${seq}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) { setDoc(j.data); setQueriedSeq(seq); }
        else { setError(j.error); setDoc(null); }
      })
      .catch(() => { setError('구매요청 조회 실패'); setDoc(null); })
      .finally(() => setLoading(false));
  };

  // 자동 조회 — autoSeq(생성된 POReqSeq)가 들어오면 입력칸 채우고 즉시 조회.
  // Number() 강제: 실행기가 문자열 seq를 넘기면 Number.isInteger(string)이 항상 false라
  // 가드가 조용히 no-op되어 자동조회가 스킵된다(Task 12 리뷰 Minor) — seqNum과 동일 패턴.
  useEffect(() => {
    const seq = Math.floor(Number(autoSeq));
    if (!(Number.isInteger(seq) && seq > 0)) return;
    setPoReqSeq(String(seq));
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
          요청번호(POReqSeq)
          <input type="number" min="1" step="1" value={poReqSeq} placeholder="POReqSeq 입력"
                 onChange={(e) => setPoReqSeq(e.target.value)} onKeyDown={onKeyDown} />
        </label>
        <button type="button" className={`${styles.toolbarBtn} ${styles.toolbarBtnPrimary}`}
                onClick={onQuery} disabled={!canQuery}>
          조회
        </button>
      </div>

      {error && <div className={styles.error}>{error}</div>}
      {loading && <div className={styles.loading}><span className={styles.spinner} /> 구매요청 조회 중…</div>}

      {!loading && !error && doc && !header && (
        <div className={styles.empty}>해당 구매요청 없음 (POReqSeq={queriedSeq})</div>
      )}

      {!loading && !error && header && (
        <>
          <div className={styles.docHeaderCard}>
            <div className={styles.docHeaderTitle}>구매요청 헤더</div>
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
        <div className={styles.empty}>요청번호(POReqSeq)를 입력하고 [조회]를 누르세요</div>
      )}
    </div>
  );
}

// /scm/label-print — 라벨출력 웹 전환 (원화면 2002696, 거래명세서_SCM 브랜치).
// 원화면은 라벨프린터로 직접 출력하지만, 웹은 스펙 §6대로 **브라우저 인쇄(@media print)** 로 재해석한다.
// 진입은 /scm/deal-statements 에서 명세서를 고른 뒤 seq 를 넘겨받는 것을 전제로 한다(점프 전용 화면).
import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import styles from '../Scm.module.css';
import { LABEL_JUMP_KEY, parseLabelJumpPayload } from '../../../lib/scm/labelJump.mjs';

const FLAGS = [
  { key: 'isUseEA', label: '단위 EA 고정' },
  { key: 'isClass', label: '품목분류 표시' },
  { key: 'isPrintDate', label: '출력일자 표시' },
  { key: 'isOtherItemNo', label: '거래처 품번 사용' },
  // 아래 4종은 거래명세서_SCM 브랜치가 값을 출력하지 않아 켜도 빈 값이다(원본 동작).
  { key: 'isOldItemNo', label: '구품번', unavailable: true },
  { key: 'isOrigin', label: '원산지', unavailable: true },
  { key: 'isLocation', label: '창고', unavailable: true },
  { key: 'isLocationNo', label: '로케이션', unavailable: true },
];

export default function ScmLabelPrintPage() {
  const router = useRouter();
  const [seq, setSeq] = useState('');
  const [flags, setFlags] = useState({});
  const [qty, setQty] = useState({});
  const [jumped, setJumped] = useState(null); // 점프 컨텍스트(표시 전용 — 권한 판단에 쓰지 않는다)
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!router.isReady) return;
    // 점프 payload 는 **표시용**이다. seq 는 쿼리를 우선하고, 서버가 소유를 다시 검증한다.
    let p = null;
    try { p = parseLabelJumpPayload(sessionStorage.getItem(LABEL_JUMP_KEY)); } catch { /* ignore */ }
    const fromQuery = router.query.seq ? String(router.query.seq) : '';
    if (p && (!fromQuery || String(p.seq) === fromQuery)) setJumped(p);
    setSeq(fromQuery || (p ? String(p.seq) : ''));
  }, [router.isReady, router.query.seq]);

  const load = useCallback(async (overrideQty) => {
    if (!seq) { setError('거래명세서 순번을 입력하거나 거래명세서현황에서 선택해 주세요.'); return; }
    setLoading(true); setError(null);
    try {
      const q = overrideQty ?? qty;
      const params = new URLSearchParams({ seq });
      for (const [k, v] of Object.entries(flags)) if (v) params.set(k, '1');
      const pairs = Object.entries(q).filter(([, v]) => Number(v) > 1).map(([i, v]) => `${i}:${v}`);
      if (pairs.length) params.set('qty', pairs.join(','));
      const r = await fetch(`/api/scm/label-print/list?${params}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setData(j);
    } catch (e) {
      setError(e.message); setData(null);
    } finally {
      setLoading(false);
    }
  }, [seq, flags, qty]);

  useEffect(() => { if (router.isReady && seq) load(); }, [router.isReady, seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (k) => () => setFlags((f) => ({ ...f, [k]: !f[k] }));

  return (
    <div className={styles.page}>
      <Head><title>라벨출력 — SCM</title></Head>
      <style jsx global>{`
        @media print {
          .noprint { display: none !important; }
          body { background: #fff; }
          .labelSheet { display: block; }
          .labelCard { break-inside: avoid; page-break-inside: avoid; }
        }
        .labelSheet { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
        .labelCard { border: 1px solid #888; border-radius: 4px; padding: 8px 10px; font-size: 13px; line-height: 1.45; }
        .labelCard .no { font-weight: 700; font-size: 15px; letter-spacing: .2px; }
        .labelCard .sub { color: #555; }
      `}</style>

      <div className="noprint">
        <h1 className={styles.title}>
          라벨출력
          {data?.scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
        </h1>
        {jumped && (
          <div className={styles.count}>
            거래명세서현황에서 선택: {jumped.dealNo}{jumped.custName ? ` · ${jumped.custName}` : ''}
          </div>
        )}
        <div className={styles.filters}>
          <div className={styles.field}><label>거래명세서 순번(Seq)</label>
            <input className={styles.input} value={seq} onChange={(e) => setSeq(e.target.value)} /></div>
          <button className={styles.btn} onClick={() => load()} disabled={loading}>
            {loading ? '조회 중…' : '조회'}
          </button>
          {data && <button className={styles.btn} onClick={() => window.print()}>인쇄</button>}
        </div>
        <div className={styles.filters}>
          {FLAGS.map((f) => (
            <label key={f.key} className={styles.field} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={!!flags[f.key]} onChange={toggle(f.key)} />
              <span>{f.label}{f.unavailable && <em style={{ color: '#999' }}> (이 명세서 미출력)</em>}</span>
            </label>
          ))}
        </div>
        {error && <div className={styles.error}>{error}</div>}
        {data && (
          <div className={styles.count}>
            명세서 {data.deal?.dealNo} · 품목 {data.total}건 · 라벨 {data.labelCount}장
          </div>
        )}
      </div>

      {data && (
        <>
          <div className={`${styles.tableWrap} noprint`}>
            <table className={styles.table}>
              <thead><tr><th>품번</th><th>품명</th><th>단위</th><th>수량</th><th>라벨 장수</th></tr></thead>
              <tbody>
                {data.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.ItemNo}</td><td>{r.ItemName}</td><td>{r.UnitName}</td>
                    <td className={styles.num}>{String(r.InQty ?? '')}</td>
                    <td>
                      <input className={styles.input} style={{ width: 70 }} value={qty[i] ?? 1}
                        onChange={(e) => setQty((q) => ({ ...q, [i]: e.target.value }))} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.rows.length === 0 && <div className={styles.empty}>조회 결과가 없습니다</div>}
            <div style={{ marginTop: 8 }}>
              <button className={styles.btn} onClick={() => load()} disabled={loading}>라벨 다시 만들기</button>
            </div>
          </div>

          <div className="labelSheet">
            {data.labels.map((l, i) => (
              <div className="labelCard" key={i}>
                <div className="no">{l.ItemNo}</div>
                <div>{l.ItemName}</div>
                <div className="sub">
                  {l.PrintQty} {l.UnitName}
                  {l.Origin ? ` · ${l.Origin}` : ''}
                  {l.ItemClassName && String(l.IsClass) === '1' ? ` · ${l.ItemClassName}` : ''}
                </div>
                {(l.WHName || l.LocationNo) && <div className="sub">{l.WHName} {l.LocationNo}</div>}
                {l.PrtDate && <div className="sub">{l.PrtDate}</div>}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

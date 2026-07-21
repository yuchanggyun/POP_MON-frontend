// frontend/pages/sl-credit/index.js — 여신 현황 목록
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { fmtAmt, usagePct, pctBadge } from '../../lib/slCreditCodes.mjs';
import styles from './SlCredit.module.css';

const PROC_LABEL = { 1086001: '무시', 1086002: '경고', 1086003: '차단' };

export default function SlCreditListPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/sl-credit/list');
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || '조회 실패');
        setData(json.data);
      } catch (e) { setError(e.message); } finally { setLoading(false); }
    })();
  }, []);

  const s = data?.settings;
  const rows = data?.rows ?? [];
  const sorted = [...rows].sort((a, b) => {
    const pa = a.isOver ? 1e9 : (usagePct(a.used, a.limit) ?? -1);
    const pb = b.isOver ? 1e9 : (usagePct(b.used, b.limit) ?? -1);
    return pb - pa;
  });

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>거래처 여신 현황</h1>
      <p className={styles.sub}>
        수주/거래명세서 저장 시 뜨는 &ldquo;여신 초과&rdquo; 팝업의 판정 기준을 그대로 보여줍니다.
        행을 클릭하면 사용액이 어떻게 계산됐는지 건별로 확인할 수 있습니다.
      </p>
      {s && (
        <div className={styles.banner}>
          <span>수주통제 <b>{String(s.E8019) === '1' ? 'ON' : 'OFF'}</b></span>
          <span>초과 시(수주) <b>{PROC_LABEL[s.E8020] ?? s.E8020}</b></span>
          <span>명세서통제 <b>{String(s.E8021) === '1' ? 'ON' : 'OFF'}</b></span>
          <span>초과 시(명세서) <b>{PROC_LABEL[s.E8022] ?? s.E8022}</b></span>
          <span>미출고 수주 유효기간 <b>{s.E8023}개월</b></span>
          <span className={styles.note}>미수누계 기산: {s.AccInitYM} ~ / 기준일 {s.StdDate}</span>
        </div>
      )}
      {loading && <p>조회 중…</p>}
      {error && <p className={styles.err}>{error}</p>}
      {!loading && !error && (
        <table className={styles.tbl}>
          <thead><tr>
            <th>거래처</th><th>통화</th><th>여신한도</th><th>특별여신</th>
            <th>미수누계①</th><th>어음미도래③</th><th>미납수주④</th><th>미청구명세서⑤</th>
            <th>사용액 합계</th><th>잔여액</th><th>소진율</th>
          </tr></thead>
          <tbody>
            {sorted.map((r) => {
              const pct = usagePct(r.used, r.limit);
              const badge = r.isExempt ? 'none' : pctBadge(pct, r.isOver);
              return (
                <tr key={`${r.custSeq}-${r.currSeq}`} className={styles.rowLink}
                    onClick={() => router.push(`/sl-credit/${r.custSeq}?currSeq=${r.currSeq}`)}>
                  <td className={styles.l}>{r.custName}</td>
                  <td>{r.currSeq}</td>
                  <td>{fmtAmt(r.maxCredit)}</td>
                  <td>{fmtAmt(r.specCredit)}</td>
                  <td>{fmtAmt(r.arSum)}</td>
                  <td>{r.isIncludeNote ? fmtAmt(r.noteSum) : <span className={styles.note}>미포함</span>}</td>
                  <td>{fmtAmt(r.orderRemain)}</td>
                  <td>{fmtAmt(r.invoiceRemain)}</td>
                  <td><b>{fmtAmt(r.used)}</b></td>
                  <td>{fmtAmt(r.remain)}</td>
                  <td><span className={`${styles.badge} ${styles[badge]}`}>
                    {r.isExempt ? '통제 제외' : r.isOver ? `초과` : pct === null ? '-' : `${pct}%`}
                  </span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className={styles.note}>
        ④⑤는 전 사업부문 합산 표시입니다. 실제 저장 시 판정은 해당 사업부문 분만 계산되므로
        화면 사용액이 판정값보다 크거나 같습니다. 정확한 판정은 상세의 시뮬레이션을 사용하세요.
      </p>
    </div>
  );
}

// frontend/pages/sl-credit/[custSeq].js — 여신 사용액 분해 + 수주 시뮬레이션
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { fmtAmt, ymdDash, interpretSimulation } from '../../lib/slCreditCodes.mjs';
import styles from './SlCredit.module.css';

export default function SlCreditDetailPage() {
  const router = useRouter();
  const { custSeq, currSeq } = router.query;
  const [data, setData] = useState(null);
  const [bizUnit, setBizUnit] = useState(0);
  const [allBizUnits, setAllBizUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [simAmt, setSimAmt] = useState('');
  const [simBu, setSimBu] = useState('');
  const [simResult, setSimResult] = useState(null);
  const [simBusy, setSimBusy] = useState(false);

  useEffect(() => {
    if (!router.isReady || !custSeq) return;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch(`/api/sl-credit/detail?custSeq=${custSeq}&currSeq=${currSeq ?? 0}&bizUnit=${bizUnit}`);
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || '조회 실패');
        setData(json.data);
        if (bizUnit === 0) {
          setAllBizUnits([...new Set([...json.data.orders, ...json.data.invoices].map((x) => x.BizUnit))]);
        }
      } catch (e) { setError(e.message); } finally { setLoading(false); }
    })();
  }, [router.isReady, custSeq, currSeq, bizUnit]);

  const sums = useMemo(() => {
    if (!data) return null;
    const h = data.header;
    const includeNote = String(h.IsIncludeNote ?? '').trim() === '1';
    const ar = data.arMonthly.reduce((s, m) => s + Number(m.Amt), 0);
    const note = data.notes.reduce((s, n) => s + Number(n.Amt), 0);
    const ord = data.orders.reduce((s, o) => s + Number(o.Remain), 0);
    const inv = data.invoices.reduce((s, v) => s + Number(v.Remain), 0);
    const limit = Number(h.MaxCredit) + Number(h.SpecCredit);
    const used = ar + (includeNote ? note : 0) + ord + inv;
    return { includeNote, ar, note, ord, inv, limit, used, remain: limit - used };
  }, [data]);

  async function runSimulate() {
    setSimBusy(true); setSimResult(null);
    try {
      const res = await fetch(`/api/sl-credit/simulate?custSeq=${custSeq}&currSeq=${currSeq ?? 0}&bizUnit=${simBu}&amt=${Number(simAmt) || 0}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '시뮬레이션 실패');
      setSimResult(interpretSimulation(json.data));
    } catch (e) { setSimResult({ verdict: 'block', label: e.message }); } finally { setSimBusy(false); }
  }

  if (loading) return <div className={styles.page}><p>조회 중…</p></div>;
  if (error) return <div className={styles.page}><p className={styles.err}>{error}</p><Link href="/sl-credit">← 목록</Link></div>;
  const h = data.header;

  return (
    <div className={styles.page}>
      <p><Link href="/sl-credit">← 여신 현황 목록</Link></p>
      <h1 className={styles.h1}>{h.CustName} — 여신 상세</h1>
      <p className={styles.sub}>
        기준일 {ymdDash(String(h.StdDate).trim())} · 미수누계 기산 {h.AccInitYM}~ ·
        수주/명세서 유효기간 {h.AvailMon}개월({ymdDash(String(h.FromDate).trim())}~)
        {allBizUnits.length >= 1 && (
          <> · 사업부문 <select value={bizUnit} onChange={(e) => setBizUnit(Number(e.target.value))}>
            <option value={0}>전체</option>
            {allBizUnits.map((b) => <option key={b} value={b}>{b}</option>)}
          </select></>
        )}
      </p>

      <div className={styles.cards}>
        <div className={styles.card}><div className={styles.k}>한도 (여신+특별)</div><div className={styles.v}>{fmtAmt(sums.limit)}</div></div>
        <div className={styles.card}><div className={styles.k}>사용액 합계</div><div className={styles.v}>{fmtAmt(sums.used)}</div></div>
        <div className={`${styles.card} ${sums.remain < 0 && sums.limit !== 0 ? styles.over : ''}`}>
          <div className={styles.k}>잔여액</div><div className={styles.v}>{fmtAmt(sums.remain)}</div>
        </div>
      </div>
      {sums.limit === 0 && (
        <p><span className={`${styles.badge} ${styles.none}`}>통제 제외</span>{' '}
          <span className={styles.note}>여신한도 미등록 — 저장 시 여신 체크 없음</span></p>
      )}

      <div className={styles.section}>
        <h2>수주 시뮬레이션 — 저장 전에 미리 확인</h2>
        <div className={styles.simBox}>
          <label>사업부문
            <select value={simBu} onChange={(e) => setSimBu(e.target.value)}>
              <option value="">선택</option>
              {allBizUnits.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </label>
          <label>수주금액(VAT 포함) <input value={simAmt} onChange={(e) => setSimAmt(e.target.value)} placeholder="3255000" /></label>
          <button onClick={runSimulate} disabled={simBusy || !simBu}>판정 미리보기</button>
          {simResult && <span className={`${styles.simVerdict} ${styles[simResult.verdict]}`}>{simResult.label}</span>}
        </div>
        <p className={styles.note}>실제 저장 시 체크 SP(_SSLCustCreditLimitCheck)를 동일 조건으로 실행한 결과입니다.</p>
      </div>

      <div className={styles.section}>
        <h2>① 미수채권 누계 — {fmtAmt(sums.ar)}</h2>
        <table className={styles.tbl}>
          <thead><tr><th>월</th><th>금액(VAT 포함, 수금 차감)</th></tr></thead>
          <tbody>{data.arMonthly.map((m) => (
            <tr key={m.SumYM}><td>{m.SumYM}</td><td>{fmtAmt(m.Amt)}</td></tr>))}
          </tbody>
        </table>
        <p className={styles.note}>여신 기준 미수누계(회기 기산)로, 채권 화면의 미수금 잔액과 정의가 다를 수 있습니다.</p>
      </div>

      <div className={styles.section}>
        <h2>③ 어음미도래 — {fmtAmt(sums.note)} {sums.includeNote ? '' : '(어음 미포함 설정 — 사용액 미가산)'}</h2>
        <table className={styles.tbl}>
          <thead><tr><th>수금번호</th><th>만기일</th><th>금액</th></tr></thead>
          <tbody>{data.notes.map((n, i) => (
            <tr key={i}><td>{n.ReceiptSeq}</td><td>{ymdDash(String(n.DueDate).trim())}</td><td>{fmtAmt(n.Amt)}</td></tr>))}
          </tbody>
        </table>
      </div>

      <div className={styles.section}>
        <h2>④ 미납 수주 잔액 — {fmtAmt(sums.ord)}</h2>
        <table className={styles.tbl}>
          <thead><tr><th>수주번호</th><th>수주일</th><th>사업부문</th><th>수주금액</th><th>중단 출고의뢰 차감</th><th>명세서 진행 차감</th><th>잔액</th></tr></thead>
          <tbody>{data.orders.map((o) => (
            <tr key={o.OrderSeq}>
              <td>{o.OrderSeq}</td><td>{ymdDash(String(o.OrderDate).trim())}</td><td>{o.BizUnit}</td>
              <td>{fmtAmt(o.OrderAmt)}</td><td>{fmtAmt(o.StopDvAmt)}</td><td>{fmtAmt(o.InvoicedAmt)}</td>
              <td><b>{fmtAmt(o.Remain)}</b></td>
            </tr>))}
          </tbody>
        </table>
        <p className={styles.note}>유효기간 내 수주 중 아직 거래명세서로 나가지 않은 잔액이 여신을 점유합니다. 오래된 수주가 잡혀 있으면 중단 처리 여부를 확인하세요.</p>
      </div>

      <div className={styles.section}>
        <h2>⑤ 미청구 명세서 잔액 — {fmtAmt(sums.inv)}</h2>
        <table className={styles.tbl}>
          <thead><tr><th>명세서번호</th><th>명세서일</th><th>사업부문</th><th>발생액</th><th>계산서 발행 차감</th><th>잔액</th></tr></thead>
          <tbody>{data.invoices.map((v) => (
            <tr key={v.InvoiceSeq}>
              <td>{v.InvoiceSeq}</td><td>{ymdDash(String(v.InvoiceDate).trim())}</td><td>{v.BizUnit}</td>
              <td>{fmtAmt(v.InvAmt)}</td><td>{fmtAmt(v.BilledAmt)}</td><td><b>{fmtAmt(v.Remain)}</b></td>
            </tr>))}
          </tbody>
        </table>
      </div>

      {data.specCredits.length > 0 && (
        <div className={styles.section}>
          <h2>특별여신</h2>
          <table className={styles.tbl}>
            <thead><tr><th>금액</th><th>시작</th><th>종료</th><th>승인</th></tr></thead>
            <tbody>{data.specCredits.map((sc, i) => (
              <tr key={i}><td>{fmtAmt(sc.SpecCreditAmt)}</td><td>{ymdDash(String(sc.SDate).trim())}</td>
                <td>{ymdDash(String(sc.EDate).trim())}</td><td>{String(sc.IsCfm).trim() === '1' ? '승인' : '미승인'}</td></tr>))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

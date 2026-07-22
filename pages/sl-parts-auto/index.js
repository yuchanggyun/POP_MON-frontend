import { useState } from 'react';
import Filters from './Filters';
import TargetGrid from './TargetGrid';
import { groupOrders } from '../../lib/slPartsAutoCodes.mjs';
import styles from './SlPartsAuto.module.css';

// run API 결과 status 코드 → 표시 라벨(run.ts/slPartsAutoRun.mjs runInvoiceStep 정본).
// O=성공, F=실패(사유는 reason), S=SKIP(재조회 시점 판정 변경), R=RESUME(백로그 소진·이미 처리됨).
const RUN_STATUS_LABEL = { O: '성공', F: '실패', S: 'SKIP(판정변경)', R: 'RESUME(이미처리)' };

export default function SlPartsAutoPage() {
  const [months, setMonths] = useState(12);
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [meta, setMeta] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState(null); // { runSeq, results, error? }

  async function handleQuery() {
    setLoading(true);
    setError('');
    setSelected(new Set());   // 재조회 = 선택 초기화 (스냅샷 불일치 방지)
    try {
      const res = await fetch(`/api/sl-parts-auto/targets?months=${months}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '조회 실패');
      setRows(json.data.rows);
      setMeta(json.meta);
    } catch (e) {
      setError(e.message);
      setRows(null);
    } finally {
      setLoading(false);
    }
  }

  function handleToggle(orderSeq) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(orderSeq)) next.delete(orderSeq); else next.add(orderSeq);
      return next;
    });
  }

  const orders = rows ? groupOrders(rows) : null;
  const targetCnt = orders ? orders.filter((o) => o.selectable).length : 0;
  const gateOpen = !!meta?.gates?.invoice;
  const runDisabled = selected.size === 0 || !gateOpen || running;

  let runBtnTitle = '';
  if (running) runBtnTitle = '처리 중입니다…';
  else if (!gateOpen) runBtnTitle = '쓰기 게이트 OFF — 일괄 진행은 Phase 2(거래명세서 실행기)에서 활성화됩니다';
  else if (selected.size === 0) runBtnTitle = '진행할 수주를 먼저 선택하세요';

  async function handleRun() {
    if (runDisabled) return;
    // 표시용 수주번호 매핑 — run API는 orderSeq만 돌려주므로, 요청 시점 스냅샷(orders)에서
    // 수주번호를 미리 붙잡아둔다(재조회 이후엔 선택 대상 그룹이 사라질 수 있다).
    const orderNoBySeq = new Map((orders || []).map((o) => [o.orderSeq, o.orderNo]));
    const orderSeqs = [...selected];

    setRunning(true);
    setRunResult(null);
    try {
      const res = await fetch('/api/sl-parts-auto/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderSeqs }),
      });
      const json = await res.json();
      if (!json.ok) {
        setRunResult({ error: json.error || '일괄 진행 실행 실패' });
      } else {
        const results = json.data.results.map((r) => ({
          ...r,
          orderNo: orderNoBySeq.get(r.orderSeq) ?? r.orderSeq,
        }));
        setRunResult({ runSeq: json.data.runSeq, results });
      }
    } catch (e) {
      setRunResult({ error: e.message });
    } finally {
      setRunning(false);
      await handleQuery(); // 실행 후 목록 재조회 — 처리된 수주는 대상에서 빠진다
    }
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>부품수주 후속 진행 대상</h1>
      <p className={styles.sub}>
        전자결재 승인이 완료된 부품 국내수주 중 미출고 잔량이 있는 건입니다.
        자동 진행 대상은 미출고 라인이 전부 부품배관창고이고 재고가 충족된 수주만입니다.
      </p>

      <Filters months={months} onMonthsChange={setMonths} onQuery={handleQuery} loading={loading} />

      {meta && orders && (
        <p className={styles.sub}>
          수주 {orders.length}건 · 라인 {meta.rowCount}건 · 대상 {targetCnt}건 · {meta.elapsedMs}ms
        </p>
      )}

      <div className={styles.runBar}>
        <button
          type="button"
          className={styles.runBtn}
          disabled={runDisabled}
          title={runBtnTitle}
          onClick={handleRun}
        >
          {running ? '처리 중…' : `일괄 진행 (${selected.size}건 선택)`}
        </button>
      </div>

      {runResult && (
        <div className={styles.runResult}>
          {runResult.error ? (
            <div className={styles.error}>{runResult.error}</div>
          ) : (
            <>
              <p className={styles.sub}>
                실행 #{runResult.runSeq} ·
                {' '}성공 {runResult.results.filter((r) => r.status === 'O').length}건
                {' '}· 실패 {runResult.results.filter((r) => r.status === 'F').length}건
                {' '}· SKIP {runResult.results.filter((r) => r.status === 'S' || r.status === 'R').length}건
              </p>
              <table className={styles.grid}>
                <thead>
                  <tr>
                    <th>수주번호</th>
                    <th>결과</th>
                    <th>명세서번호</th>
                    <th>사유</th>
                  </tr>
                </thead>
                <tbody>
                  {runResult.results.map((r) => (
                    <tr key={r.orderSeq}>
                      <td>{r.orderNo}</td>
                      <td>{RUN_STATUS_LABEL[r.status] ?? r.status}</td>
                      <td>{r.invoiceNo ?? ''}</td>
                      <td>{r.reason ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}

      <TargetGrid rows={rows} loading={loading} error={error} selected={selected} onToggle={handleToggle} />
    </div>
  );
}

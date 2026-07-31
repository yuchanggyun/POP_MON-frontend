import { useState } from 'react';
import Filters from './Filters';
import TargetGrid from './TargetGrid';
import { groupOrders } from '../../lib/slPartsAutoCodes.mjs';
import styles from './SlPartsAuto.module.css';

// run API 결과 최상위 status 코드 → 표시 라벨(run.ts/slPartsAutoRun.mjs runInvoiceStep 정본).
// 이 값은 항상 Step1(명세서) 결과 그대로다(하위호환) — O=성공, F=실패(사유는 reason),
// S=SKIP(재조회 시점 판정 변경), R=RESUME(백로그 소진·이미 처리됨 또는 Step2 재개 시도).
// 단계별(명세서/출고/계산서) 상세는 아래 결과 표(steps[] 기반, buildResultRows)에서 별도 렌더한다.

// ─── [Phase 3 Task 5, Phase 4 Task 5 확장] steps[] → 수주×단계(명세서/출고/계산서) 표시용
//   순수 뷰모델 ─────────────────────────────────────────────────────────────────
// 이 화면(index.js) 전용 로컬 헬퍼 — 경로한정 커밋 범위(pages/sl-parts-auto/ +
// pages/api/sl-parts-auto/targets.ts만) 때문에 lib/에 별도 모듈로 분리하지 않고 인라인한다.
// 정본(shape): lib/slPartsAutoRun.mjs `runInvoiceStep`/`attemptStep3` JSDoc — results[].steps는
//   `{step:1|2|3, status:('O'|'F'|'S'|'R'), invoiceSeq?, invoiceNo?, billSeq?, billNo?, reason?}`
//   배열이고, 이 수주에서 "실제 시도된" 스텝만 담는다(Step1 실패/스킵이면 Step2/Step3 항목 자체가
//   없음 — steps.length===1).
// 이 순수 변환 로직은 아래 조합으로 유닛 검증 완료(개발 중 임시 node:test로 O/F/S/R × 시도유무
// 전 조합 확인 — 결과 렌더 함수를 실행 API에 fake 데이터로 태우지 않는다는 브리프 제약을 지키기
// 위해 임시 스크립트로 격리 검증했다. 커밋 대상은 아래 최종본뿐이다).

/** 상태 코드 → 한국어 라벨. 화면에 코드(O/F/S/R)를 날 것으로 노출하지 않는다(브리프 요구). */
const STEP_STATUS_LABEL = { O: '완료', F: '실패', S: '건너뜀', R: '재개' };

function stepStatusLabel(status) {
  if (status === null || status === undefined) return '';
  return STEP_STATUS_LABEL[status] ?? String(status);
}

/** steps 배열에서 특정 step 번호 항목을 찾는다. 없으면 null. */
function pickStep(steps, stepNo) {
  if (!Array.isArray(steps)) return null;
  return steps.find((s) => s?.step === stepNo) ?? null;
}

function buildStepCell(stepEntry) {
  if (!stepEntry) {
    return {
      attempted: false, statusCode: null, label: '—', invoiceNo: null, billNo: null, reason: null,
    };
  }
  return {
    attempted: true,
    statusCode: stepEntry.status ?? null,
    label: stepStatusLabel(stepEntry.status),
    invoiceNo: stepEntry.invoiceNo ?? null,
    // [Phase 4 Task 5] Step3(계산서) 성공 시 attemptStep3가 담아주는 billNo — 담당자가 ERP에서
    // 바로 조회할 수 있도록 명세서번호(invoiceNo)와 동형으로 노출한다.
    billNo: stepEntry.billNo ?? null,
    reason: stepEntry.reason ?? null,
  };
}

/**
 * run API 결과 1건(steps 포함, handleRun이 orderNo를 이미 병합한 형태) → 표 렌더용 뷰모델.
 * Step1(명세서)/Step2(출고확정)/Step3(계산서)이 각각 시도되지 않았으면(steps에 항목 없음)
 * attempted:false로 표시한다(라벨 '—') — 시도조차 안 된 것과 시도 후 SKIP('S')은 의미가 다르다.
 */
function buildResultRow(result) {
  const r = result ?? {};
  return {
    orderSeq: r.orderSeq,
    orderNo: r.orderNo ?? r.orderSeq,
    invoice: buildStepCell(pickStep(r.steps, 1)),
    delv: buildStepCell(pickStep(r.steps, 2)),
    bill: buildStepCell(pickStep(r.steps, 3)),
  };
}

/** results 배열 전체를 buildResultRow로 매핑. 비배열은 빈 배열(방어). */
function buildResultRows(results) {
  return Array.isArray(results) ? results.map(buildResultRow) : [];
}

/**
 * 게이트 조합 → [일괄 진행] 버튼 라벨/툴팁에 표기할 "개방 단계" 문구.
 * [Phase 4 Task 5] bill(계산서) 게이트 추가 — invoice와 함께 열려있으면 이름을 이어붙이고
 * (예: '명세서+출고+계산서'), invoice가 닫혀있는데 delv/bill만 열려있으면 재개 대상 문구로
 * 표기한다(delv 단독 케이스는 기존 문구 '출고만(재개 대상)'을 그대로 보존).
 */
function gateScopeLabel({ invoice, delv, bill } = {}) {
  const nonInvoiceOpen = [];
  if (delv) nonInvoiceOpen.push('출고');
  if (bill) nonInvoiceOpen.push('계산서');

  if (invoice) {
    if (nonInvoiceOpen.length === 0) return '명세서까지';
    return ['명세서', ...nonInvoiceOpen].join('+');
  }
  if (nonInvoiceOpen.length === 0) return '없음';
  if (nonInvoiceOpen.length === 1) return `${nonInvoiceOpen[0]}만(재개 대상)`;
  return `${nonInvoiceOpen.join('+')}(재개 대상)`;
}

// 단계별(steps[].status) 배지 색상 — TargetGrid의 배지 3색 규약(styles.badgeOk 등)과 동형,
// 이 화면 전용 톤(styles.stepO 등, SlPartsAuto.module.css)으로 별도 정의.
const STEP_BADGE_CLASS = {
  O: styles.stepO, F: styles.stepF, S: styles.stepS, R: styles.stepR,
};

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
  // [Phase 3 Task 5] 버튼 활성화 조건은 기존 그대로(명세서 게이트 기준) — 이 목록에 뜨는 대상(badge=
  // 'target')은 전부 잔량>0 신규 수주라 Step1(명세서)이 열려야 실질적으로 진행할 수 있다. 출고확정
  // 전용(delv만 ON) 재개 대상은 잔량이 0이라 애초에 이 목록/선택에 나타나지 않는다 — disabled 조건은
  // 브리프 지시대로 변경하지 않는다.
  const gateInvoice = !!meta?.gates?.invoice;
  const gateDelv = !!meta?.gates?.delv;
  // [Phase 4 Task 5] bill(계산서) 게이트 표시 추가 — 표시/툴팁 전용, 버튼 활성화 조건은
  // 브리프 지시대로 그대로(명세서 게이트 기준) 둔다.
  const gateBill = !!meta?.gates?.bill;
  const gateOpen = gateInvoice;
  const runDisabled = selected.size === 0 || !gateOpen || running;
  const scopeLabel = gateScopeLabel({ invoice: gateInvoice, delv: gateDelv, bill: gateBill });

  let runBtnTitle = '';
  if (running) runBtnTitle = '처리 중입니다…';
  else if (!gateOpen) {
    // [Phase 3 Task 5, Phase 4 Task 5 확장] 명세서 게이트 OFF일 때도 출고/계산서 게이트 상태를
    // 함께 알려준다 — delv/bill만 켜져 있으면(부분 개방) 이 화면에서 선택 가능한 신규 수주는
    // 진행되지 않고, 이미 존재하는 재개 대상만 서버 배치에서 처리된다는 뜻이라 사용자가 혼동하지
    // 않도록 명시한다.
    const resumeOpen = [];
    if (gateDelv) resumeOpen.push('출고확정');
    if (gateBill) resumeOpen.push('계산서');
    runBtnTitle = resumeOpen.length > 0
      ? `명세서 게이트(SL_PARTS_AUTO_WRITE_INVOICE) OFF — 신규 명세서 생성은 비활성입니다. ${resumeOpen.join('/')} 게이트만 열려 있어 재개 대상(기존 처리 건)만 자동 처리됩니다.`
      : '쓰기 게이트 OFF — 일괄 진행은 Phase 2(거래명세서 실행기)에서 활성화됩니다';
  } else if (selected.size === 0) runBtnTitle = '진행할 수주를 먼저 선택하세요';
  else runBtnTitle = `개방 단계: ${scopeLabel} — 선택한 ${selected.size}건을 진행합니다`;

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
        자동 진행 대상은 사업부가 AT·CP·RD·특장이고(그 외 사업부는 대상외 표시) 재고가 충족된 수주만입니다.
      </p>

      <Filters months={months} onMonthsChange={setMonths} onQuery={handleQuery} loading={loading} />

      {meta && orders && (
        <p className={styles.sub}>
          수주 {orders.length}건 · 라인 {meta.rowCount}건 · 대상 {targetCnt}건 · {meta.elapsedMs}ms
        </p>
      )}

      {meta?.gates && (
        // [Phase 3 Task 5, Phase 4 Task 5 확장] 게이트 상태를 화면에 명시 노출 — 버튼 disabled
        // 이유를 툴팁 호버 없이도 바로 확인할 수 있게 한다(meta.gates.bill은 이번 태스크에서
        // targets.ts에 신규 추가, isPartsAutoBillWriteEnabled 재사용).
        <p className={styles.gateStatus}>
          게이트 — 명세서:{' '}
          <span className={gateInvoice ? styles.gateOn : styles.gateOff}>{gateInvoice ? '열림' : '닫힘'}</span>
          {' '}· 출고확정:{' '}
          <span className={gateDelv ? styles.gateOn : styles.gateOff}>{gateDelv ? '열림' : '닫힘'}</span>
          {' '}· 계산서:{' '}
          <span className={gateBill ? styles.gateOn : styles.gateOff}>{gateBill ? '열림' : '닫힘'}</span>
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
          {running ? '처리 중…' : gateOpen
            ? `일괄 진행 (${scopeLabel} · ${selected.size}건 선택)`
            : `일괄 진행 (${selected.size}건 선택)`}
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
              {/* [Phase 3 Task 5, Phase 4 Task 5 확장] 수주×단계(명세서/출고/계산서) 표 —
                  buildResultRows가 steps[]에서 각 스텝이 "실제 시도됐는지"까지 구분해 뷰모델을
                  만든다(미시도='—', 시도 후 결과는 한국어 라벨). Step3 성공 시 billNo를 함께
                  노출해 담당자가 ERP에서 바로 찾을 수 있게 한다. 최상위 요약 카운트(위 줄)는
                  기존처럼 Step1 기준 status 그대로 유지. */}
              <table className={styles.grid}>
                <thead>
                  <tr>
                    <th>수주번호</th>
                    <th>명세서</th>
                    <th>명세서 사유</th>
                    <th>출고확정</th>
                    <th>출고 사유</th>
                    <th>계산서</th>
                    <th>계산서 사유</th>
                  </tr>
                </thead>
                <tbody>
                  {buildResultRows(runResult.results).map((row) => (
                    <tr key={row.orderSeq}>
                      <td>{row.orderNo}</td>
                      <td>
                        <span className={`${styles.stepBadge} ${STEP_BADGE_CLASS[row.invoice.statusCode] ?? styles.stepNone}`}>
                          {row.invoice.label}
                        </span>
                        {row.invoice.invoiceNo && <span className={styles.stepInvoiceNo}>{row.invoice.invoiceNo}</span>}
                      </td>
                      <td>{row.invoice.reason ?? ''}</td>
                      <td>
                        <span className={`${styles.stepBadge} ${STEP_BADGE_CLASS[row.delv.statusCode] ?? styles.stepNone}`}>
                          {row.delv.label}
                        </span>
                      </td>
                      <td>{row.delv.reason ?? ''}</td>
                      <td>
                        <span className={`${styles.stepBadge} ${STEP_BADGE_CLASS[row.bill.statusCode] ?? styles.stepNone}`}>
                          {row.bill.label}
                        </span>
                        {row.bill.billNo && <span className={styles.stepInvoiceNo}>{row.bill.billNo}</span>}
                      </td>
                      <td>{row.bill.reason ?? ''}</td>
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

// /scm/work-report — 외주구매실적등록(SCM) 웹 재현 (원화면 2002609). 데이터는 fetch만.
// 두 진입 모드:
//  (1) 점프 수신: osp-orders(외주발주조회)에서 라디오 선택 → sessionStorage 계약키로 넘어온
//      workOrderSeq/workOrderSerl을 order-detail/materials 병렬 fetch → order-detail 1행의
//      WorkOrderNo로 reports 조회. sessionStorage는 1회성(사용 후 제거).
//  (2) 단독 조회: 점프 데이터가 없으면 지시번호(workOrderNo) 입력 → reports 조회만.
// 저장(POST save)은 서브2 통제검증 전까지 항상 403 GATE_OFF — 응답 message를 안내 배너로 표시.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import styles from '../Scm.module.css';

// osp-orders index.js(jumpToWorkReport)가 세팅하는 계약 키(권위).
// 값 shape: { keys: [{ workOrderSeq, workOrderSerl }], savedAt } — 단일 선택이라 keys[0]만 사용.
const JUMP_STORAGE_KEY = 'scm.ospOrders.jump.workReport';

function todayYmd() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}

// sessionStorage 점프 payload → 유효 키 1건. 계약 위반(비JSON/빈 keys/양의 정수 아님)은 null로 폴백 유도.
function parseJumpKeys(raw) {
  if (!raw) return null;
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return null; }
  const keys = Array.isArray(parsed?.keys) ? parsed.keys : null;
  if (!keys || keys.length === 0) return null;
  const first = keys[0];
  const workOrderSeq = Number(first?.workOrderSeq);
  const workOrderSerl = Number(first?.workOrderSerl);
  if (!Number.isInteger(workOrderSeq) || workOrderSeq <= 0) return null;
  if (!Number.isInteger(workOrderSerl) || workOrderSerl <= 0) return null;
  return { workOrderSeq, workOrderSerl };
}

// ① 지시 상세 — 브리프 지정 주요 필드
const ORDER_DETAIL_FIELDS = [
  { key: 'WorkOrderNo', label: '작업지시번호' },
  { key: 'WorkOrderDate', label: '지시일' },
  { key: 'GoodItemNo', label: '품번' },
  { key: 'GoodItemName', label: '품명' },
  { key: 'ProcName', label: '공정' },
  { key: 'IsConfirm', label: '확정' },
  { key: 'CustSeq', label: '거래처' },
];

// ② 기존 실적 목록 — 실키는 T5 확정 전, 후보 컬럼. 값 없는 키는 숨기지 않고 빈칸으로 표시.
const REPORT_COLS = [
  { key: 'WorkDate', label: '작업일' },
  { key: 'ProdQty', label: '생산수량' },
  { key: 'OKQty', label: '양품수량' },
  { key: 'BadQty', label: '불량수량' },
  { key: 'RealLotNo', label: 'LotNo' },
  { key: 'Remark', label: '비고' },
];

const MAX_MATERIAL_COLS = 12;

export default function ScmWorkReportPage() {
  const [mode, setMode] = useState('single'); // 'single' | 'jump' — SSR 기본 단독. 마운트 후 점프 판별.
  const [keys, setKeys] = useState(null);
  const [jumpBanner, setJumpBanner] = useState(null); // 점프 데이터 없음/무효 안내
  const [orderDetail, setOrderDetail] = useState(null);
  const [materials, setMaterials] = useState(null);
  const [reports, setReports] = useState(null);
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [workOrderNoInput, setWorkOrderNoInput] = useState('');

  // 저장(입력) 폼
  // workHour/procHour/serialNoFrom — Task 6(wr_field_sourcing.md §1-4 BLOCKED 해소, T5 리뷰 확정):
  // 2909.DataBlock1 NOT NULL 필드 중 광역 다값(단위 불명 등)이라 ownerRow/파생 유도가 불가능해
  // 서비스 계약 필수 입력필드로 확정됐다 — 기본값은 빈 문자열(사용자가 반드시 입력해야 검증 통과).
  const [formData, setFormData] = useState(() => ({
    workDate: todayYmd(), okQty: '', badQty: '', lotNo: '', remark: '',
    workHour: '', procHour: '', serialNoFrom: '',
  }));
  const [writeEnabled, setWriteEnabled] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveBanner, setSaveBanner] = useState(null);

  const jumpHandled = useRef(false);

  // 쓰기 게이트 상태 — 1회 조회(실패해도 조회 화면은 정상 동작).
  useEffect(() => {
    fetch('/api/scm/work-report/save')
      .then((r) => r.json())
      .then((j) => setWriteEnabled(!!j.writeEnabled))
      .catch(() => { /* 상태 조회 실패 시 라벨만 기본(개방 전) 유지 */ });
  }, []);

  // 점프 계약키 소비 — 1회성(성공/실패 무관 즉시 제거).
  useEffect(() => {
    if (jumpHandled.current) return;
    jumpHandled.current = true;
    let raw = null;
    try { raw = sessionStorage.getItem(JUMP_STORAGE_KEY); } catch { raw = null; }
    try { sessionStorage.removeItem(JUMP_STORAGE_KEY); } catch { /* ignore */ }
    if (raw === null) return; // 점프 없이 진입 — 단독 모드 유지(배너 없음)
    const parsedKeys = parseJumpKeys(raw);
    if (!parsedKeys) {
      setJumpBanner('점프 데이터가 유효하지 않습니다 — 외주발주조회에서 지시를 선택해 다시 진입하세요. (단독 조회 모드로 전환)');
      return;
    }
    setKeys(parsedKeys);
    setMode('jump');
  }, []);

  // 점프 모드 데이터 로드 — order-detail+materials 병렬 fetch → order-detail 1행의 WorkOrderNo로 reports.
  useEffect(() => {
    if (mode !== 'jump' || !keys) return;
    let cancelled = false;
    setLoading(true); setError(null);
    const qs = new URLSearchParams({ workOrderSeq: String(keys.workOrderSeq), workOrderSerl: String(keys.workOrderSerl) });
    (async () => {
      try {
        const [odRes, matRes] = await Promise.all([
          fetch(`/api/scm/work-report/order-detail?${qs}`),
          fetch(`/api/scm/work-report/materials?${qs}`),
        ]);
        const [odJson, matJson] = await Promise.all([odRes.json(), matRes.json()]);
        if (cancelled) return;
        if (!odRes.ok) throw new Error(odJson.error || '지시 상세 조회 실패');
        if (!matRes.ok) throw new Error(matJson.error || '투입자재 조회 실패');
        setOrderDetail(odJson.rows);
        setMaterials(matJson.rows);
        setScope(odJson.scope);

        const workOrderNo = odJson.rows?.[0]?.WorkOrderNo;
        if (workOrderNo) {
          const rr = await fetch(`/api/scm/work-report/reports?workOrderNo=${encodeURIComponent(workOrderNo)}`);
          const rj = await rr.json();
          if (cancelled) return;
          if (!rr.ok) throw new Error(rj.error || '실적 목록 조회 실패');
          setReports(rj.rows);
        } else {
          setReports([]);
        }
      } catch (e) {
        if (!cancelled) setError(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [mode, keys]);

  // 단독 모드 — 지시번호 입력으로 실적 목록만 조회.
  const loadSingle = useCallback(async () => {
    const workOrderNo = workOrderNoInput.trim();
    if (!workOrderNo) return;
    setLoading(true); setError(null);
    try {
      const r = await fetch(`/api/scm/work-report/reports?workOrderNo=${encodeURIComponent(workOrderNo)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setReports(j.rows); setScope(j.scope);
    } catch (e) {
      setError(e.message); setReports(null);
    } finally {
      setLoading(false);
    }
  }, [workOrderNoInput]);

  const setForm = (k) => (e) => setFormData((f) => ({ ...f, [k]: e.target.value }));

  // 저장 실행 — 게이트 OFF가 기본이므로 항상 403이 예상되나, 실제 응답 message를 그대로 배너로 표시.
  const doSave = async () => {
    if (saveBusy) return;
    setSaveBusy(true); setSaveBanner(null);
    try {
      const r = await fetch('/api/scm/work-report/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workOrderSeq: keys?.workOrderSeq ?? null,
          workOrderSerl: keys?.workOrderSerl ?? null,
          workDate: formData.workDate,
          okQty: formData.okQty,
          badQty: formData.badQty,
          lotNo: formData.lotNo,
          remark: formData.remark,
          workHour: formData.workHour,
          procHour: formData.procHour,
          serialNoFrom: formData.serialNoFrom,
        }),
      });
      const j = await r.json().catch(() => ({}));
      setSaveBanner(j.message || j.error || `HTTP ${r.status}`);
    } catch (e) {
      setSaveBanner(`저장 요청 실패: ${e.message}`);
    } finally {
      setSaveBusy(false);
    }
  };

  const matCols = materials && materials.length > 0 ? Object.keys(materials[0]).slice(0, MAX_MATERIAL_COLS) : [];

  return (
    <div className={styles.page}>
      <Head><title>외주구매실적등록 — SCM</title></Head>
      <h1 className={styles.title}>
        외주구매실적등록(SCM)
        {scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
      </h1>

      {jumpBanner && <div className={`${styles.banner} ${styles.bannerInfo}`}>{jumpBanner}</div>}

      {mode === 'single' && (
        <div className={styles.filters}>
          <div className={styles.field}><label>작업지시번호</label>
            <input className={styles.input} value={workOrderNoInput} onChange={(e) => setWorkOrderNoInput(e.target.value)} /></div>
          <button className={styles.btn} onClick={loadSingle} disabled={loading || !workOrderNoInput.trim()}>{loading ? '조회 중…' : '조회'}</button>
          <div className={`${styles.banner} ${styles.bannerInfo}`}>외주발주조회에서 지시를 선택하면 상세·자재까지 조회됩니다.</div>
        </div>
      )}

      {error && <div className={styles.error}>{error}</div>}

      {mode === 'jump' && (
        <>
          <div className={styles.section}>
            <h2 className={styles.sectionTitle}>① 지시 상세</h2>
            {orderDetail && orderDetail.length > 0 ? (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <tbody>
                    {ORDER_DETAIL_FIELDS.map((f) => (
                      <tr key={f.key}>
                        <th>{f.label}</th>
                        <td>{String(orderDetail[0][f.key] ?? '')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              !loading && <div className={styles.empty}>지시 상세 없음</div>
            )}
          </div>

          <div className={styles.section}>
            <h2 className={styles.sectionTitle}>③ 투입자재</h2>
            {materials && materials.length > 0 ? (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead><tr>{matCols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>
                    {materials.map((r, i) => (
                      <tr key={i}>{matCols.map((c) => <td key={c}>{String(r[c] ?? '')}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              !loading && <div className={styles.empty}>투입자재 없음</div>
            )}
          </div>
        </>
      )}

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>② 기존 실적 목록</h2>
        {reports && reports.length > 0 ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr>{REPORT_COLS.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
              <tbody>
                {reports.map((r, i) => (
                  <tr key={i}>{REPORT_COLS.map((c) => <td key={c.key}>{String(r[c.key] ?? '')}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          reports && <div className={styles.empty}>조회된 실적이 없습니다</div>
        )}
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>실적 입력</h2>
        {mode === 'jump' ? (
          <>
            {saveBanner && <div className={`${styles.banner} ${styles.bannerWarn}`}>{saveBanner}</div>}
            <div className={styles.form}>
              <div className={styles.field}><label>작업일 (YYYYMMDD)</label>
                <input className={styles.input} value={formData.workDate} onChange={setForm('workDate')} /></div>
              <div className={styles.field}><label>양품수량</label>
                <input className={styles.input} value={formData.okQty} onChange={setForm('okQty')} /></div>
              <div className={styles.field}><label>불량수량</label>
                <input className={styles.input} value={formData.badQty} onChange={setForm('badQty')} /></div>
              <div className={styles.field}><label>LotNo</label>
                <input className={styles.input} value={formData.lotNo} onChange={setForm('lotNo')} /></div>
              <div className={styles.field}><label>비고</label>
                <input className={styles.input} value={formData.remark} onChange={setForm('remark')} /></div>
              {/* Task 6(wr_field_sourcing.md §1-4) — 서비스 계약 필수 입력필드. WorkHour 단위(시/분)는
                  미확증(§1-4: 8 vs 480 동시 최빈값) — 라벨에 단위를 표기하지 않고 원화면 참조를 안내한다. */}
              <div className={styles.field}><label>작업시간</label>
                <input className={styles.input} value={formData.workHour} onChange={setForm('workHour')}
                  placeholder="원화면과 동일 단위로 입력" /></div>
              <div className={styles.field}><label>실작업시간(공수)</label>
                <input className={styles.input} value={formData.procHour} onChange={setForm('procHour')}
                  placeholder="원화면과 동일 단위로 입력" /></div>
              <div className={styles.field}><label>시작 Serial(선택)</label>
                <input className={styles.input} value={formData.serialNoFrom} onChange={setForm('serialNoFrom')} /></div>
              <button className={styles.btn} onClick={doSave} disabled={saveBusy}>
                {saveBusy ? '저장 중…' : `저장${writeEnabled ? '' : ' (개방 전)'}`}
              </button>
            </div>
          </>
        ) : (
          <div className={`${styles.banner} ${styles.bannerInfo}`}>
            실적 입력은 외주발주조회에서 지시를 선택해 진입하세요
          </div>
        )}
      </div>
    </div>
  );
}

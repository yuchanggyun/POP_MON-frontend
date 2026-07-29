// /bom-hub-progress — BOMHub 진행현황_EVDM (원본 2003568) 웹 재현. 조회 전용(READ-ONLY).
// 실측 근거: docs/bomhub-basic-web/probes/screen_2003568.md
//
// ★ 원본은 **탭 2개**다(Lua 가 탭 인덱스로 SP 를 분기). 웹도 같은 구조로 재현한다.
//     Tab1 진행현황 — 호기별 **단계별 미처리 건수 8종** (단일 결과셋 32열)
//     Tab2 금액합계 — **희소행렬**(행=호기 × 열) 에 금액
//
// ★ 이 화면의 핵심 제약: **사양명(SpecSeq) 이 필수**다.
//   원본 SP 가 `AND a.SpecSeq = @SpecSeq` 로 0 을 "전체"로 받지 않아, 선택 없이는 항상 0행이다.
//   그래서 사양명을 고르기 전에는 조회 버튼을 막고 안내를 띄운다 —
//   빈 화면을 보여주고 "데이터가 없다"고 오해하게 두지 않는다.
import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import styles from './BomHubProgress.module.css';

/** Tab1 그리드 — 원본 `_TCAPgmSheets`(2003568) 주 시트 Col 순 32열 실측. `hid` 는 원본 [HID]. */
const TAB1_COLS = [
  { key: 'SpecSeq', label: '사양구조내부코드', hid: true },
  { key: 'OrderInfoSeq', label: '수주내부관리순번', hid: true },
  { key: 'ModelSeq', label: '제품내부코드', hid: true },
  { key: 'ModelName', label: '제품명' },
  { key: 'SerialNo', label: '제작호기' },
  { key: 'SalesArea', label: '판매지역' },
  { key: 'SpecDate', label: '수주일자', date: true },
  { key: 'TargetDvDate', label: '출하목표일', date: true },
  { key: 'DvDate', label: '출하일', date: true },
  { key: 'Qty', label: '출하대수', num: true },
  { key: 'OrderDvDate', label: '계약납기', date: true },
  { key: 'Certi1', label: '인증1내부코드', hid: true },
  { key: 'Certi2', label: '인증2내부코드', hid: true },
  { key: 'Certi1Name', label: '인증1' },
  // ⚠ 원본에서 `Certi2Name`(캡션 '인증2(X)')은 [HID]이고, 별도 `Certi3`가 '인증2'로 표시된다.
  //   인증2 컬럼이 교체된 흔적으로 보인다. 임의로 정리하지 않고 원본 표시 상태를 그대로 따른다.
  { key: 'Certi2Name', label: '인증2(X)', hid: true },
  { key: 'Certi3', label: '인증2' },
  { key: 'Chassis', label: '샤시(동력장치)' },
  { key: 'Color1', label: '색상1' },
  { key: 'Color2', label: '색상2' },
  { key: 'Color3', label: '색상3' },
  { key: 'FileSeq', label: '파일내부순번', hid: true },
  { key: 'Remark', label: '비고' },
  // ── 업무 핵심: 단계별 미처리 건수 8종 ──
  { key: 'PDCnt', label: '설계 미처리', num: true, cnt: true },
  { key: 'PDBomCnt', label: '설계 미배포', num: true, cnt: true },
  { key: 'POCnt', label: '구매 미처리', num: true, cnt: true },
  { key: 'POReqQty', label: '구매요청 미진행', num: true, cnt: true },
  { key: 'ApproReqQty', label: '구매품의 미진행', num: true, cnt: true },
  { key: 'POQty', label: '구매발주 미진행', num: true, cnt: true },
  { key: 'DelvQty', label: '구매납품 미진행', num: true, cnt: true },
  { key: 'DelvInQty', label: '구매입고 미진행', num: true, cnt: true },
  { key: 'LastUserName', label: '최종수정자' },
  { key: 'LastDateTime', label: '최종수정일' },
];

function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : String(v);
}
function fmtYmd(v) {
  const s = String(v ?? '');
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}
const toInput = (ymd) => (/^\d{8}$/.test(ymd) ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : '');
const fromInput = (s) => String(s || '').replace(/-/g, '');

export default function BomHubProgressPage() {
  const [tab, setTab] = useState(1);
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(null);
  const [specSeq, setSpecSeq] = useState('');
  const [orderInfo, setOrderInfo] = useState([]);
  const [modelSeq, setModelSeq] = useState('');
  const [fDate, setFDate] = useState('');
  const [tDate, setTDate] = useState('');
  const [endYN, setEndYN] = useState(false); // 원본 DefaultValue='' → 미체크
  const [showHidden, setShowHidden] = useState(false);

  const [result, setResult] = useState(null);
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

  useEffect(() => {
    if (!bizUnit || !specSeq) { setOrderInfo([]); return; }
    const q = new URLSearchParams({ division: 'general', bizUnit: String(bizUnit), specSeq: String(specSeq) });
    fetch(`/api/bom-hub-query/order-info?${q}`)
      .then((r) => r.json())
      .then((j) => setOrderInfo(j.ok ? j.data.rows : []))
      .catch(() => setOrderInfo([]));
  }, [bizUnit, specSeq]);

  const bizUnits = useMemo(
    () => [...new Map(specs.map((s) => [s.BizUnit, s.BizUnitName])).entries()], [specs]);
  const specRows = useMemo(() => specs.filter((s) => s.BizUnit === bizUnit), [specs, bizUnit]);
  const models = useMemo(
    () => [...new Map(orderInfo.map((o) => [o.ModelSeq, o.ModelName])).entries()], [orderInfo]);

  const visibleCols = useMemo(
    () => (showHidden ? TAB1_COLS : TAB1_COLS.filter((c) => !c.hid)), [showHidden]);

  // Tab2 희소 셀 → 좌표 조회용 Map (2차원 배열로 펼치지 않는다)
  const cellMap = useMemo(() => {
    const m = new Map();
    if (result?.tab === 2) for (const [r, c, v] of result.data.cells) m.set(`${r}:${c}`, v);
    return m;
  }, [result]);

  const canQuery = Boolean(bizUnit && specSeq);

  const run = (nextTab = tab) => {
    if (!canQuery) { setError('사업부문과 사양명을 선택하세요'); return; }
    setLoading(true); setError(null);
    const q = new URLSearchParams({ tab: String(nextTab), bizUnit: String(bizUnit), specSeq: String(specSeq) });
    if (modelSeq) q.set('modelSeq', String(modelSeq));
    if (fDate) q.set('fDate', fDate);
    if (tDate) q.set('tDate', tDate);
    q.set('endYN', endYN ? '1' : '0'); // ★ 항상 명시 — ''를 보내면 SP가 0행을 준다
    fetch(`/api/bom-hub-progress/list?${q}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) setResult(j); else { setError(j.error); setResult(null); } })
      .catch(() => { setError('조회 실패'); setResult(null); })
      .finally(() => setLoading(false));
  };

  const switchTab = (t) => { setTab(t); setResult(null); setError(null); if (canQuery) run(t); };

  return (
    <>
      <Head><title>BOMHub 진행현황</title></Head>
      <div className={styles.layout}>
        <h1 className={styles.title}>
          BOMHub 진행현황
          <span className={styles.origin}>원본 2003568 · FrmPDGroupStructureProgressStatus_evdm · 조회 전용</span>
        </h1>

        {/* 원본과 같은 탭 2개 — Lua 가 탭 인덱스로 SP 를 분기하는 구조의 재현 */}
        <div className={styles.tabs}>
          <button type="button" className={tab === 1 ? styles.tabOn : styles.tab} onClick={() => switchTab(1)}>진행현황</button>
          <button type="button" className={tab === 2 ? styles.tabOn : styles.tab} onClick={() => switchTab(2)}>금액합계</button>
        </div>

        <div className={styles.filterBar}>
          <label>사업부문{' '}
            <select value={bizUnit ?? ''} onChange={(e) => { setBizUnit(Number(e.target.value)); setSpecSeq(''); setModelSeq(''); setResult(null); }}>
              {bizUnits.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>
          <label className={styles.req}>사양명{' '}
            <select value={specSeq} onChange={(e) => { setSpecSeq(e.target.value); setModelSeq(''); setResult(null); setError(null); }}>
              <option value="">선택 필수</option>
              {specRows.map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
            </select>
          </label>
          <label>제품명{' '}
            <select value={modelSeq} onChange={(e) => { setModelSeq(e.target.value); setResult(null); }} disabled={!models.length}>
              <option value="">{models.length ? '전체' : '사양명 먼저'}</option>
              {models.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>
          <label className={styles.dateGrp}>출하일{' '}
            <input type="date" value={toInput(fDate)} onChange={(e) => { setFDate(fromInput(e.target.value)); setResult(null); }} />
            {' ~ '}
            <input type="date" value={toInput(tDate)} onChange={(e) => { setTDate(fromInput(e.target.value)); setResult(null); }} />
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={endYN} onChange={(e) => { setEndYN(e.target.checked); setResult(null); }} />
            출하완료제외
          </label>
          <button type="button" onClick={() => run()} disabled={loading || !canQuery}>조회</button>
        </div>

        {!specSeq && (
          <div className={styles.hint}>
            <b>사양명</b>을 선택해야 조회할 수 있습니다.
            원본 SP 가 사양구조를 "전체"로 조회하지 않아, 선택하지 않으면 결과가 항상 비어 있습니다.
          </div>
        )}

        {error && <div className={styles.error}>{error}</div>}
        {loading && <div className={styles.loading}><span className={styles.spinner} /> 조회 중…</div>}

        {/* ── Tab1: 진행현황 ── */}
        {!loading && result?.tab === 1 && (
          <>
            <div className={styles.metaBar}>
              총 <b>{result.meta.rowCount.toLocaleString()}행</b> · {result.meta.columns.length}열
              {' '}· 조회 {Math.round(result.meta.elapsedMs / 100) / 10}s
              <label className={styles.colToggle}>
                <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
                내부키 컬럼 표시
              </label>
            </div>
            {result.meta.rowCount === 0 ? (
              <div className={styles.empty}>해당 조건의 진행현황이 없습니다</div>
            ) : (
              <div className={styles.gridWrap}>
                <table className={styles.grid}>
                  <thead><tr>{visibleCols.map((c) => (
                    <th key={c.key} className={c.cnt ? styles.cntHead : undefined}>{c.label}</th>
                  ))}</tr></thead>
                  <tbody>
                    {result.data.rows.map((r, i) => (
                      <tr key={`${r.OrderInfoSeq}-${i}`}>
                        {visibleCols.map((c) => {
                          const v = r[c.key];
                          // 미처리 건수는 0이 정상(진행 완료)이므로 0 초과만 강조한다
                          const alert = c.cnt && Number(v) > 0;
                          return (
                            <td key={c.key} className={[c.num ? styles.num : '', alert ? styles.cntAlert : ''].filter(Boolean).join(' ')}>
                              {c.num ? fmtNum(v) : c.date ? fmtYmd(v) : v ?? ''}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* ── Tab2: 금액합계 (희소행렬) ── */}
        {!loading && result?.tab === 2 && (
          <>
            <div className={styles.metaBar}>
              <b>{result.meta.rowCount.toLocaleString()}행</b> × <b>{result.meta.colCount}열</b>
              {' '}· 값 {result.meta.cellCount.toLocaleString()}칸(채움률 {result.meta.density}%)
              {' '}· 조회 {Math.round(result.meta.elapsedMs / 100) / 10}s
            </div>
            {result.meta.rowCount === 0 ? (
              <div className={styles.empty}>해당 조건의 금액 데이터가 없습니다</div>
            ) : (
              <div className={styles.gridWrap}>
                <table className={styles.grid}>
                  <thead>
                    <tr>
                      <th>제품명</th><th>제작호기</th>
                      {result.data.columns.map((c) => <th key={c.colIdx} title={c.titleSeq}>{c.title}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {result.data.rows.map((r) => (
                      <tr key={r.rowIdx}>
                        <td>{r.modelName}</td>
                        <td>{r.serialNo}</td>
                        {result.data.columns.map((c) => {
                          const v = cellMap.get(`${r.rowIdx}:${c.colIdx}`);
                          return <td key={c.colIdx} className={styles.num}>{v === undefined ? '' : fmtNum(v)}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

// /pbom-weekly — BOMHub 자재정보주간조회_EVDM (원본 2003637) 웹 재현. 조회 전용(READ-ONLY).
// 조사: K개발3 / 운영 실측·구현: K개발1 — docs/bomhub-basic-web/probes/screen_2003637.md
//
// ★ 이 화면에서 반드시 재현해야 할 것 — **행 색상 경고**
//   원본 Lua: RequestYN='1' 인 행 전체 배경을 -647854 (= 0xFFF61D52) 로 칠한다.
//   의미: `DATEDIFF(DAY, GETDATE(), 공정시작일) < 리드타임` AND 구매대상 AND 미중단 AND 미입고
//        → "리드타임 안에 못 맞추는 미입고 구매대상 자재" 경고다. 이 화면의 존재 이유에 가깝다.
//   ⚠ RequestYN 은 그리드에서 [HID]지만 **색상 판정에 쓰이므로 API가 반드시 내려줘야 한다.**
//   ⚠ 색상 해석이 ARGB(246,29,82 붉은 핑크) / BGR(82,29,246 푸른 보라) 두 갈래인데
//     업무 의미상 붉은 계열로 **추정**했다. 육안 확인 후 확정 필요.
//
// ★ 기간이 성능을 좌우한다: 하루 16,468행/4.6초 · 31일 233,817행/9.6초.
//   원본 기본값은 `YMD ~ YMD`(오늘 하루)다 — 화면명이 '주간'인데 기본값은 하루라는 불일치가 있으나
//   원본 실측을 그대로 따른다(초기화 Lua 에도 덮어쓰기 없음).
import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import styles from './PbomWeekly.module.css';

/** 원본 `_TCAPgmSheets`(2003637) Col 순 40열 실측. `hid:true` 는 원본 [HID]. */
const GRID_COLS = [
  { key: 'OrderInfoSeq', label: 'OrderInfoSeq', hid: true },
  { key: 'BizUnit', label: 'BizUnit', hid: true },
  { key: 'ProdPlanSeq', label: '생산계획코드', hid: true },
  { key: 'ProdPlanNo', label: '생산계획번호' },
  { key: 'SpecSeq', label: 'SpecSeq', hid: true },
  { key: 'SpecSerl', label: 'SpecSerl', hid: true },
  { key: 'SpecName', label: '사양구조' },
  { key: 'ModelSeq', label: 'ModelSeq', hid: true },
  { key: 'ModelName', label: '기종' },
  { key: 'SerialNo', label: '제작호기' },
  { key: 'SpecDetailName', label: '관리그룹' },
  { key: 'SpecDetailNameK', label: '사양설명' },
  { key: 'BomOrderSeq', label: 'BomOrderSeq', hid: true },
  { key: 'BomOrderSerl', label: 'BomOrderSerl', hid: true },
  { key: 'PItemNo', label: '사양품번' },
  { key: 'ItemNo', label: '자재번호' },
  { key: 'ItemName', label: '자재명' },
  // ⚠ 그리드 정의는 `POYn` 인데 SP 출력은 `POYN` 이다(대소문자). lib 에서 별칭을 만들어 둔다.
  { key: 'POYn', label: '구매여부' },
  { key: 'IsStop', label: '구매중단' },
  { key: 'IsStopRemark', label: '구매중단사유' },
  { key: 'PDYN', label: '유상사급' },
  { key: 'ConsignedMatYN', label: '무상사급' },
  { key: 'Qty', label: '수량', num: true },
  { key: 'NeedQty1', label: '소요수량', num: true },
  { key: 'OrderQty', label: '총소요수량', num: true },
  { key: 'POReqQty', label: '요청진행수량', num: true },
  { key: 'ApproReqQty', label: '품의진행수량', num: true },
  { key: 'POQty', label: '발주진행수량', num: true },
  { key: 'DelvQty', label: '납품진행수량', num: true },
  { key: 'DelvInQty', label: '입고진행수량', num: true },
  { key: 'RequestDate', label: '공정시작일자', date: true },
  { key: 'ProcTypeName', label: 'POP공정흐름명' },
  { key: 'RequestYN', label: 'RequestYN', hid: true }, // 색상 판정용 — 숨김이지만 필수
  { key: 'UserName', label: '구매담당자' },
  { key: 'LeadTime', label: 'LeadTime', num: true },
  { key: 'MatProcName', label: '자재관리공정' },
  { key: 'PurCustName', label: '거래처' },
  { key: 'EmpName', label: '자재담당자' },
  { key: 'ColorName', label: '색상코드' },
  { key: 'CoatYN', label: '도장여부' },
];

/** 원본 체크박스 5종 — DefaultValue 실측(개발/운영 메타 동일). 순서는 원본 ControlSeq 순. */
const CHECKS = [
  { key: 'inOutCheckYN', label: '출하완료제외', def: true },
  { key: 'poYn', label: '구매대상', def: true },
  { key: 'isStop', label: '구매중단제외', def: false },
  { key: 'partYN', label: '구매입고완료', def: false },
  { key: 'pdYn', label: '사급제외', def: true },
];

function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ko-KR', { maximumFractionDigits: 3 }) : String(v);
}
function fmtYmd(v) {
  const s = String(v ?? '');
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}
function todayYmd() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}
const toInput = (ymd) => (/^\d{8}$/.test(ymd) ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : '');
const fromInput = (s) => String(s || '').replace(/-/g, '');

export default function PbomWeeklyPage() {
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(null);
  const [specSeq, setSpecSeq] = useState('');
  const [orderInfo, setOrderInfo] = useState([]);
  const [modelSeq, setModelSeq] = useState('');
  const [serialFrom, setSerialFrom] = useState('');
  const [serialTo, setSerialTo] = useState('');
  // ★ 원본 DefaultValue = 'YMD ~ YMD' = 오늘 하루
  const [from, setFrom] = useState(todayYmd());
  const [to, setTo] = useState(todayYmd());
  const [flags, setFlags] = useState(() => Object.fromEntries(CHECKS.map((c) => [c.key, c.def])));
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
    () => (showHidden ? GRID_COLS : GRID_COLS.filter((c) => !c.hid)), [showHidden]);

  const rangeDays = useMemo(() => {
    if (!/^\d{8}$/.test(from) || !/^\d{8}$/.test(to)) return null;
    const d = (s) => new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T00:00:00Z`);
    return Math.round((d(to) - d(from)) / 86400000) + 1;
  }, [from, to]);

  const onQuery = () => {
    if (!bizUnit) { setError('사업부문을 선택하세요'); return; }
    setLoading(true); setError(null);
    const q = new URLSearchParams({ bizUnit: String(bizUnit), from, to });
    if (specSeq) q.set('specSeq', String(specSeq));
    if (modelSeq) q.set('modelSeq', String(modelSeq));
    if (serialFrom) q.set('serialNoFrom', serialFrom);
    if (serialTo) q.set('serialNoTo', serialTo);
    // ★ 체크박스는 **항상 명시 전송**. 생략하면 API가 원본 기본값으로 되돌리므로 해제가 무시된다.
    for (const c of CHECKS) q.set(c.key, flags[c.key] ? '1' : '0');

    fetch(`/api/pbom-weekly/list?${q}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) setResult(j); else { setError(j.error); setResult(null); } })
      .catch(() => { setError('조회 실패'); setResult(null); })
      .finally(() => setLoading(false));
  };

  return (
    <>
      <Head><title>BOMHub 자재정보주간조회</title></Head>
      <div className={styles.layout}>
        <h1 className={styles.title}>
          BOMHub 자재정보주간조회
          <span className={styles.origin}>원본 2003637 · FrmPDGroupStructureWeeklyQuery_evdm · 조회 전용</span>
        </h1>

        <div className={styles.filterBar}>
          <label>사업부문{' '}
            <select value={bizUnit ?? ''} onChange={(e) => { setBizUnit(Number(e.target.value)); setSpecSeq(''); setModelSeq(''); setResult(null); }}>
              {bizUnits.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>
          <label>사양구조{' '}
            <select value={specSeq} onChange={(e) => { setSpecSeq(e.target.value); setModelSeq(''); setResult(null); }}>
              <option value="">전체</option>
              {specRows.map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
            </select>
          </label>
          <label>기종{' '}
            <select value={modelSeq} onChange={(e) => { setModelSeq(e.target.value); setResult(null); }} disabled={!models.length}>
              <option value="">{models.length ? '전체' : '사양구조 먼저'}</option>
              {models.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          </label>

          <label className={styles.dateGrp}>공정시작일자{' '}
            <input type="date" value={toInput(from)} onChange={(e) => { setFrom(fromInput(e.target.value)); setResult(null); }} />
            {' ~ '}
            <input type="date" value={toInput(to)} onChange={(e) => { setTo(fromInput(e.target.value)); setResult(null); }} />
            {rangeDays !== null && (
              <span className={rangeDays > 31 ? styles.rangeBad : styles.rangeOk}>{rangeDays}일</span>
            )}
          </label>

          <label>제작호기{' '}
            <input className={styles.serial} value={serialFrom} placeholder="From" list="wSerial"
              onChange={(e) => { setSerialFrom(e.target.value); setResult(null); }} />
          </label>
          <label>~{' '}
            <input className={styles.serial} value={serialTo} placeholder="To" list="wSerial"
              onChange={(e) => { setSerialTo(e.target.value); setResult(null); }} />
          </label>
          <datalist id="wSerial">
            {[...new Set(orderInfo.map((o) => o.SerialNo).filter(Boolean))].map((s) => <option key={s} value={s} />)}
          </datalist>

          {CHECKS.map((c) => (
            <label key={c.key} className={styles.check}>
              <input type="checkbox" checked={flags[c.key]}
                onChange={(e) => { setFlags((f) => ({ ...f, [c.key]: e.target.checked })); setResult(null); }} />
              {c.label}
            </label>
          ))}

          <button type="button" onClick={onQuery} disabled={loading || !bizUnit}>조회</button>
        </div>

        <div className={styles.hint}>
          이 화면은 <b>공정시작일자 기간</b>이 성능을 좌우합니다 — 하루 약 1.6만행(4.6초), 한 달 23만행(9.6초).
          최대 <b>31일</b>까지 조회할 수 있습니다.
          <span className={styles.legendInline}><span className={styles.swatch} /> 표시된 행은 <b>리드타임 내 입고가 어려운 자재</b>입니다.</span>
        </div>

        {error && <div className={styles.error}>{error}</div>}
        {loading && <div className={styles.loading}><span className={styles.spinner} /> 조회 중… (기간이 길면 10초 이상 걸립니다)</div>}

        {!loading && result && (
          <>
            <div className={styles.metaBar}>
              {result.meta.truncated ? (
                <>
                  <b>{result.meta.rowCount.toLocaleString()}행 표시</b>
                  <span className={styles.warn}>
                    {' '}· 전체 {result.meta.totalRowCount.toLocaleString()}행 중 상한({result.meta.capN.toLocaleString()})까지만 —
                    기간을 좁히세요
                  </span>
                </>
              ) : (
                <>총 <b>{result.meta.rowCount.toLocaleString()}행</b></>
              )}
              {' '}· {result.meta.rangeDays}일 · 조회 {Math.round(result.meta.elapsedMs / 100) / 10}s
              <label className={styles.colToggle}>
                <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
                내부키 컬럼 표시
              </label>
            </div>

            {result.meta.rowCount === 0 ? (
              <div className={styles.empty}>
                해당 조건의 자재정보가 없습니다
                <div className={styles.emptyHint}>
                  공정시작일자 기간에 해당하는 자재가 없을 수 있습니다. 기간을 넓혀 보세요.
                </div>
              </div>
            ) : (
              <div className={styles.gridWrap}>
                <table className={styles.grid}>
                  <thead>
                    <tr>{visibleCols.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
                  </thead>
                  <tbody>
                    {result.data.rows.map((r, i) => (
                      // ★ 원본 Lua 재현: RequestYN='1' 이면 행 전체 경고색
                      <tr key={`${r.BomOrderSeq}-${r.BomOrderSerl}-${i}`}
                          className={String(r.RequestYN ?? '') === '1' ? styles.alertRow : undefined}>
                        {visibleCols.map((c) => (
                          <td key={c.key} className={c.num ? styles.num : undefined}>
                            {c.num ? fmtNum(r[c.key]) : c.date ? fmtYmd(r[c.key]) : r[c.key] ?? ''}
                          </td>
                        ))}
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

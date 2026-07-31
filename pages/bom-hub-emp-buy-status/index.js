// 화면8 BOMHub-담당자별구매진행상황조회_EVDM (2003638) — `/bom-hub-emp-buy-status`
//
// 구매담당자별로 «어느 단계에서 멈춰 있는 자재»를 찾는 화면이다.
// 계층: 사업부문 → 사양구조(필수) → [기종·호기·기간·담당자] → 조회
//
// ⛔ 원본의 Event 19「구매중단」(실테이블 IsStop/IsStopRemark UPDATE)은 웹에 없다 — SP 미등재.
//
// ★ 이 화면 고유의 UI 요건 2가지 (실측에서 나온 것)
//   ① **누적조회 의미 표기** — 체크 하나로 0행 ↔ 827행이 갈린다.
//      사용자가 「구매입고 미진행 0건」을 보고 "다 입고됐다"고 오해하면 업무 판단이 틀어진다.
//   ② **사양구조 필수** — 비우면 108,411행 / 21초(실측). 조회 자체를 막고 이유를 말한다.
import { useCallback, useMemo, useState } from 'react';
import styles from './EmpBuyStatus.module.css';
import {
  COLUMNS, PO_STATUS, QUERY_DEFAULTS, POCHK_HINT, EMPTY_HINT_WHEN_EXCLUSIVE,
  visibleColumns, fmtCell, isUrgent,
} from '../../lib/bomHubEmpBuyStatusCodes.mjs';

async function getJson(url) {
  const r = await fetch(url);
  const b = await r.json();
  if (!b.ok) throw new Error(b.error || '조회 실패');
  return b;
}

const STAGE_LABELS = [
  ['poReq', '구매요청'], ['appro', '구매품의'], ['po', '구매발주'],
  ['delv', '구매납품'], ['delvIn', '구매입고'],
];

export default function EmpBuyStatusPage() {
  const [bizUnit, setBizUnit] = useState('');
  const [specSeq, setSpecSeq] = useState('');
  const [specs, setSpecs] = useState([]);

  const [serialFrom, setSerialFrom] = useState('');
  const [serialTo, setSerialTo] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [userName, setUserName] = useState('');
  const [realPOName, setRealPOName] = useState('');

  // 원본 컨트롤 DefaultValue 그대로 — 체크 3종 기본 ON, 진행상황 '선택안함'
  const [inOutCheckYN, setInOutCheckYN] = useState(QUERY_DEFAULTS.InOutCheckYN === '1');
  const [poYn, setPoYn] = useState(QUERY_DEFAULTS.POYn === '1');
  const [isStop, setIsStop] = useState(QUERY_DEFAULTS.IsStop === '1');
  const [poChk, setPoChk] = useState(QUERY_DEFAULTS.POchk === '1');
  const [poStatus, setPoStatus] = useState(QUERY_DEFAULTS.POStatus);

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [showKeys, setShowKeys] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [queried, setQueried] = useState(false);

  const cols = useMemo(() => visibleColumns(COLUMNS, showKeys), [showKeys]);
  const canQuery = Boolean(bizUnit && specSeq);

  const loadSpecs = useCallback(async (bu) => {
    setErr(''); setBusy('specs'); setSpecs([]); setSpecSeq('');
    try {
      const b = await getJson(`/api/bom-hub-emp-buy-status/specs?BizUnit=${encodeURIComponent(bu)}`);
      setSpecs(b.data.rows || []);
    } catch (e) { setErr(String(e.message)); } finally { setBusy(''); }
  }, []);

  const search = useCallback(async () => {
    if (!canQuery) return;
    setErr(''); setBusy('rows');
    try {
      // ★ 플래그는 항상 '0'/'1' 로 명시 전송한다 — 비우면 SP 가 조용히 0행을 준다.
      const qs = new URLSearchParams({
        BizUnit: bizUnit,
        SpecSeq: specSeq,
        SerialNoFrom: serialFrom,
        SerialNoTo: serialTo,
        SrartDate: fromDate.replace(/-/g, ''),   // ← 원본 오타가 계약
        EndDate: toDate.replace(/-/g, ''),
        InOutCheckYN: inOutCheckYN ? '1' : '0',
        POYn: poYn ? '1' : '0',
        IsStop: isStop ? '1' : '0',
        POchk: poChk ? '1' : '0',
        POStatus: String(poStatus),
        UserName: userName,
        RealPOName: realPOName,
      });
      const b = await getJson(`/api/bom-hub-emp-buy-status/rows?${qs}`);
      setRows(b.data.rows || []);
      setMeta(b.meta);
      setQueried(true);
    } catch (e) { setErr(String(e.message)); setRows([]); setMeta(null); setQueried(true); }
    finally { setBusy(''); }
  }, [canQuery, bizUnit, specSeq, serialFrom, serialTo, fromDate, toDate,
    inOutCheckYN, poYn, isStop, poChk, poStatus, userName, realPOName]);

  const summary = meta?.summary;
  const exclusiveEmpty = queried && rows.length === 0 && !poChk && !err;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>BOMHub 담당자별 구매진행상황</h1>
        <span className={styles.pgm}>2003638</span>
        <span className={styles.readonly}>조회 전용</span>
      </header>

      <section className={styles.filters}>
        <label>
          <span>사업부문</span>
          <input type="number" value={bizUnit} placeholder="예: 2"
            onChange={(e) => setBizUnit(e.target.value)}
            onBlur={(e) => e.target.value && loadSpecs(e.target.value)} />
        </label>

        <label>
          <span>사양구조 <b className={styles.req}>필수</b></span>
          <select value={specSeq} disabled={!specs.length}
            onChange={(e) => setSpecSeq(e.target.value)}>
            <option value="">
              {specs.length ? '선택하세요'
                : busy === 'specs' ? '불러오는 중…'
                  : bizUnit ? '해당 사업부문에 사양구조 0건' : '사업부문을 먼저 입력'}
            </option>
            {specs.map((s) => <option key={s.SpecSeq} value={s.SpecSeq}>{s.SpecName}</option>)}
          </select>
        </label>

        <label>
          <span>제작호기 (From)</span>
          <input value={serialFrom} onChange={(e) => setSerialFrom(e.target.value)} placeholder="비우면 전체" />
        </label>
        <label>
          <span>제작호기 (To)</span>
          <input value={serialTo} onChange={(e) => setSerialTo(e.target.value)} placeholder="비우면 전체" />
        </label>

        <label>
          <span>구매계획일자 (From)</span>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </label>
        <label>
          <span>구매계획일자 (To)</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </label>

        <label>
          <span>구매담당자</span>
          <input value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="이름 완전일치" />
        </label>
        <label>
          <span>발주담당자</span>
          <input value={realPOName} onChange={(e) => setRealPOName(e.target.value)} placeholder="이름 완전일치" />
        </label>

        <label className={styles.wide}>
          <span>구매진행상황</span>
          <select value={poStatus} onChange={(e) => setPoStatus(Number(e.target.value))}>
            {PO_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>

        <div className={styles.checks}>
          <label className={styles.check}>
            <input type="checkbox" checked={inOutCheckYN} onChange={(e) => setInOutCheckYN(e.target.checked)} />
            <span>출하완료제외</span>
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={poYn} onChange={(e) => setPoYn(e.target.checked)} />
            <span>구매대상</span>
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={isStop} onChange={(e) => setIsStop(e.target.checked)} />
            <span>구매중단제외</span>
          </label>
          <label className={`${styles.check} ${styles.checkHint}`}>
            <input type="checkbox" checked={poChk} onChange={(e) => setPoChk(e.target.checked)} />
            <span>누적조회</span>
            <em>— {POCHK_HINT}</em>
          </label>
        </div>

        <button className={styles.primary} onClick={search} disabled={!canQuery || busy === 'rows'}>
          {busy === 'rows' ? '조회 중…' : '조회'}
        </button>
      </section>

      {!canQuery && (
        <p className={styles.hint}>
          사업부문과 <b>사양구조</b>를 선택하면 조회할 수 있습니다.
          사양구조를 비우고 조회하면 10만 행이 넘어 20초 이상 걸리기 때문에 필수로 두었습니다.
        </p>
      )}

      {err && <p className={styles.error}>{err}</p>}

      {summary && (
        <section className={styles.summary}>
          <div className={styles.stat}><b>{summary.itemCount.toLocaleString()}</b><span>자재</span></div>
          {STAGE_LABELS.map(([k, label]) => (
            <div key={k} className={styles.stat}>
              <b>{summary.stage[k].toLocaleString()}</b><span>{label} 미진행</span>
            </div>
          ))}
          <div className={`${styles.stat} ${styles.urgent}`}>
            <b>{summary.urgent.toLocaleString()}</b><span>납기임박</span>
          </div>
        </section>
      )}

      {meta && (
        <p className={styles.metaLine}>
          {meta.rowCount.toLocaleString()}행 · {meta.elapsedMs}ms
          {meta.truncated && <b className={styles.trunc}> · 상한 {meta.cap.toLocaleString()}행으로 잘림(전체 {meta.totalRowCount.toLocaleString()}행)</b>}
          <button className={styles.linkBtn} onClick={() => setShowKeys((v) => !v)}>
            {showKeys ? '내부키 숨기기' : '내부키 보기'}
          </button>
        </p>
      )}

      {exclusiveEmpty && <p className={styles.hint}>{EMPTY_HINT_WHEN_EXCLUSIVE}</p>}

      {rows.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>{cols.map((c) => <th key={c.field}>{c.title}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.BomOrderSeq}-${r.BomOrderSerl}-${i}`}
                  className={isUrgent(r) ? styles.rowUrgent : undefined}>
                  {cols.map((c) => (
                    <td key={c.field} className={c.type === 'num' ? styles.num : undefined}>
                      {fmtCell(r, c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

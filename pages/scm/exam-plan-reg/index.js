// /scm/exam-plan-reg — 출장검사계획등록(원화면 2000061). SCM Phase 2 (쓰기, 게이트 OFF 출시).
import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import styles from '../Scm.module.css';

function ymd(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}
function defaultRange() {
  const to = new Date();
  const fr = new Date(to.getTime() - 30 * 86400000);
  return { dateFr: ymd(fr), dateTo: ymd(to) };
}

const COLS = [
  { key: 'PONo', label: '발주번호' },
  { key: 'ItemNo', label: '품번' },
  { key: 'ItemName', label: '품명' },
  { key: 'Spec', label: '규격' },
  { key: 'CustName', label: '거래처' },
  { key: 'Seq', label: '수주순번' },
  { key: 'ExamSeq', label: '검사순번' },
  { key: 'CheckRes', label: '등록됨' },
];

export default function ScmExamPlanRegPage() {
  const [filters, setFilters] = useState(() => ({ ...defaultRange(), itemName: '', custName: '', itemCheck: '' }));
  const [rows, setRows] = useState(null);
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [sel, setSel] = useState(null);          // 선택 행 인덱스
  const [form, setForm] = useState({ resDate: '', reqDate: '', examNote: '', remark: '' });
  const [saveMsg, setSaveMsg] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null); setSaveMsg(null);
    try {
      const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
      const r = await fetch(`/api/scm/exam-plan-reg/list?${qs}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setRows(j.rows); setScope(j.scope); setSel(null);
    } catch (e) {
      setError(e.message); setRows(null);
    } finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    if (sel === null || !rows?.[sel]) return;
    setSaving(true); setSaveMsg(null);
    try {
      const r = await fetch('/api/scm/exam-plan-reg/save', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: { seq: rows[sel].Seq },
          form: { ...form, dateFr: filters.dateFr, dateTo: filters.dateTo },
        }),
      });
      const j = await r.json();
      if (r.status === 403 && j.error === 'GATE_OFF') {
        // 게이트 OFF 상태에서도 배선이 어디까지 도달했는지 보여준다(결함 마스킹 방지).
        setSaveMsg({ kind: 'gate', text: `쓰기 게이트 OFF — 저장되지 않았습니다. 전송 예정 값: ${JSON.stringify(j.wouldWrite)}` });
      } else if (!r.ok) {
        setSaveMsg({ kind: 'err', text: j.error || `HTTP ${r.status}` });
      } else {
        setSaveMsg({ kind: 'ok', text: '저장되었습니다' });
        await load();
      }
    } catch (e) {
      setSaveMsg({ kind: 'err', text: e.message });
    } finally { setSaving(false); }
  };

  return (
    <div className={styles.page}>
      <Head><title>출장검사계획등록 — SCM</title></Head>
      <h1 className={styles.title}>
        출장검사계획등록
        {scope?.forced && <span className={styles.scopeBadge}>내 거래처 데이터만 표시</span>}
      </h1>

      <div className={styles.filters}>
        <div className={styles.field}><label>발주일자 From (YYYYMMDD)</label>
          <input className={styles.input} value={filters.dateFr} onChange={set('dateFr')} /></div>
        <div className={styles.field}><label>발주일자 To</label>
          <input className={styles.input} value={filters.dateTo} onChange={set('dateTo')} /></div>
        <div className={styles.field}><label>품명</label>
          <input className={styles.input} value={filters.itemName} onChange={set('itemName')} /></div>
        <div className={styles.field}><label>거래처</label>
          <input className={styles.input} value={filters.custName} onChange={set('custName')} /></div>
        <div className={styles.field}><label>검사대상만(1)</label>
          <input className={styles.input} value={filters.itemCheck} onChange={set('itemCheck')} /></div>
        <button className={styles.btn} onClick={load} disabled={loading}>{loading ? '조회 중…' : '조회'}</button>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {rows && (
        <>
          <div className={styles.count}>{rows.length.toLocaleString()}건</div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th className={styles.radioCol}></th>{COLS.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className={styles.radioCol}>
                      <input type="radio" name="examPick" checked={sel === i} onChange={() => setSel(i)} />
                    </td>
                    {COLS.map((c) => <td key={c.key}>{String(r[c.key] ?? '')}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <div className={styles.empty}>조회 결과가 없습니다</div>}
          </div>

          {sel !== null && (
            <div className={styles.filters} style={{ marginTop: 16 }}>
              <div className={styles.field}><label>검사예정일 (필수, YYYYMMDD)</label>
                <input className={styles.input} value={form.resDate} onChange={setF('resDate')} /></div>
              <div className={styles.field}><label>검사요청일</label>
                <input className={styles.input} value={form.reqDate} onChange={setF('reqDate')} /></div>
              <div className={styles.field}><label>검사내용</label>
                <input className={styles.input} value={form.examNote} onChange={setF('examNote')} /></div>
              <div className={styles.field}><label>비고</label>
                <input className={styles.input} value={form.remark} onChange={setF('remark')} /></div>
              <button className={styles.btn} onClick={save} disabled={saving || !form.resDate}>
                {saving ? '저장 중…' : '등록'}
              </button>
            </div>
          )}

          {saveMsg && (
            <div className={saveMsg.kind === 'err' ? styles.error : styles.count} style={{ marginTop: 8 }}>
              {saveMsg.text}
            </div>
          )}
        </>
      )}
    </div>
  );
}

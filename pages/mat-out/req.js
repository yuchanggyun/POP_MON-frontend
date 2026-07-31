// frontend/pages/mat-out/req.js
// 자재출고요청입력(추가)_evdm (PgmSeq 2002642) — 웹 전환 화면.
//
// 원화면 흐름을 그대로 따른다: 조회(m2) → 선택 → 3계층 표시 → 저장(m3).
//   ⚠ 상세는 `OutReqSeq` 로만 조회된다. 요청번호를 실어 보내면 SP 가 조용히 무시하고 0행을 준다
//     (`_SPDMMOutReqQuery` 의 OPENXML WITH 에 OutReqNo 가 없다 — 원문 실측).
//     그래서 목록(5369)에서 건을 골라 내부코드를 받아 온다.
//
// ⛔ 저장은 게이트(`MATOUT_REQ_WRITE_ENABLED`) 기본 OFF다. 화면은 그 상태를 숨기지 않고 드러낸다.
import { useCallback, useState } from 'react';
import { HEADER_FIELDS, DETAIL_COLUMNS } from '../../lib/matOutReqView.mjs';
import { fmtYmd, fmtNum, fmtBool, defaultRange, toYmd } from '../../lib/matOutView.mjs';
import styles from './MatOut.module.css';

function Grid({ cols, rows, empty }) {
  if (!rows?.length) return <p className={styles.emptyBox}>{empty}</p>;
  return (
    <div className={styles.tblWrap}>
      <table className={styles.tbl}>
        <thead>
          <tr><th>No</th>{cols.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className={styles.num}>{i + 1}</td>
              {cols.map((c) => (
                <td key={c.key} className={c.num ? styles.num : undefined}>
                  {c.num ? fmtNum(r[c.key])
                    : c.ymd ? fmtYmd(r[c.key])
                      : c.bool ? fmtBool(r[c.key]) : (r[c.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function MatOutReqPage() {
  const [range, setRange] = useState(() => defaultRange());
  const [reqNo, setReqNo] = useState('');
  const [list, setList] = useState(null);
  const [detail, setDetail] = useState(null);
  const [picked, setPicked] = useState(null);
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const [saveMsg, setSaveMsg] = useState(null);

  const searchList = useCallback(async () => {
    setLoading('list'); setError(''); setDetail(null); setPicked(null); setSaveMsg(null);
    try {
      const p = new URLSearchParams({ ReqDate: toYmd(range.from), ReqDateTo: toYmd(range.to) });
      if (reqNo.trim()) p.set('OutReqNo', reqNo.trim());
      const j = await (await fetch(`/api/mat-out/req-list?${p}`)).json();
      if (!j.ok) throw new Error(j.error || '조회 실패');
      setList(j.data);
    } catch (e) { setError(e.message); setList(null); } finally { setLoading(''); }
  }, [range, reqNo]);

  const openDetail = useCallback(async (outReqSeq) => {
    setLoading('detail'); setError(''); setSaveMsg(null); setPicked(outReqSeq);
    try {
      const j = await (await fetch(`/api/mat-out/req-detail?OutReqSeq=${outReqSeq}`)).json();
      if (!j.ok) throw new Error(j.error || '조회 실패');
      setDetail(j.data);
    } catch (e) { setError(e.message); setDetail(null); } finally { setLoading(''); }
  }, []);

  // 저장 — 게이트 OFF 면 403 이 온다. 화면은 그 사실을 그대로 보여준다.
  const save = useCallback(async () => {
    if (!detail?.header) return;
    setLoading('save'); setSaveMsg(null);
    try {
      const res = await fetch('/api/mat-out/req-save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          header: detail.header, goods: detail.goods, items: detail.items, userSeq: 1,
        }),
      });
      const j = await res.json();
      setSaveMsg({ status: res.status, code: j.code, text: j.error ?? JSON.stringify(j.data) });
    } catch (e) {
      setSaveMsg({ status: 0, code: 'NET', text: e.message });
    } finally { setLoading(''); }
  }, [detail]);

  // 목록 표시용 — 요청번호/요청일/부서/자재명 정도만 뽑아 가볍게 보여준다.
  const listCols = (list?.columns ?? []).filter((c) => !c.internal).slice(0, 8);
  const h = detail?.header ?? {};

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>자재출고요청 입력(추가)</h1>
      <p className={styles.sub}>
        K-System 제뉴인 <b>자재출고요청입력(추가)_evdm</b>(PgmSeq 2002642)의 웹 전환본입니다.
        원화면과 동일한 조회 SP·봉투(헤더 <code>DataBlock1</code> / 공정품 <code>DataBlock2</code> /
        자재 <code>DataBlock3</code>)를 그대로 호출합니다.
      </p>

      <div className={styles.hint}>
        ⛔ <b>저장은 기본 차단</b>되어 있습니다(<code>MATOUT_REQ_WRITE_ENABLED</code>).
        개발 DB(<code>.71</code>) 선행 통제와 NET-ZERO 원복은 통과했고, 운영 반영은 결재 후입니다.
        아래 「저장 실행」은 <b>차단 동작을 확인하는 용도</b>입니다.
      </div>

      <div className={styles.cond}>
        <div className={styles.field}>
          <label>요청일</label>
          <div className={styles.dateRange}>
            <input type="date" value={range.from}
              onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
            <span>~</span>
            <input type="date" value={range.to}
              onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
          </div>
        </div>
        <div className={styles.field}>
          <label>요청번호</label>
          <input type="text" value={reqNo} onChange={(e) => setReqNo(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') searchList(); }} />
        </div>
        <button type="button" className={styles.btn} onClick={searchList} disabled={!!loading}>
          {loading === 'list' ? '조회 중…' : '조회'}
        </button>
      </div>

      {error && <p className={styles.err}>{error}</p>}

      {list && (
        <>
          <div className={styles.meta}>
            <span>목록 (원본 5369) · {list.rowCount.toLocaleString('ko-KR')}건</span>
            <span>행을 클릭하면 상세를 엽니다</span>
          </div>
          <div className={`${styles.tblWrap} ${styles.listWrap}`}>
            <table className={styles.tbl}>
              <thead><tr><th>선택</th>{listCols.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
              <tbody>
                {list.rows.map((r, i) => (
                  <tr key={i} className={r.OutReqSeq === picked ? styles.rowOn : undefined}>
                    <td>
                      <button type="button" className={styles.btnGhost}
                        onClick={() => openDetail(r.OutReqSeq)} disabled={!!loading}>
                        열기
                      </button>
                    </td>
                    {listCols.map((c) => (
                      <td key={c.key} className={c.num ? styles.num : undefined}>
                        {c.num ? fmtNum(r[c.key]) : c.ymd ? fmtYmd(r[c.key]) : (r[c.key] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
                {list.rows.length === 0 && (
                  <tr><td className={styles.empty} colSpan={listCols.length + 1}>조회된 자료가 없습니다.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {loading === 'detail' && <p className={styles.sub}>상세 조회 중…</p>}

      {detail && (
        <>
          <h2 className={styles.h2}>요청 헤더</h2>
          <div className={styles.headerBox}>
            {HEADER_FIELDS.map((f) => (
              <div className={styles.headerItem} key={f.key}>
                <span className={styles.headerLabel}>{f.label}</span>
                <span className={styles.headerValue}>
                  {f.ymd ? fmtYmd(h[f.key]) : f.bool ? fmtBool(h[f.key]) : (h[f.key] ?? '')}
                </span>
              </div>
            ))}
          </div>

          <h2 className={styles.h2}>공정품 ({detail.counts.goods}건)</h2>
          <Grid cols={DETAIL_COLUMNS.goods} rows={detail.goods}
            empty="공정품이 없습니다 (요청에 따라 비어 있을 수 있습니다)." />

          <h2 className={styles.h2}>소요 자재 ({detail.counts.items}건)</h2>
          <Grid cols={DETAIL_COLUMNS.items} rows={detail.items} empty="자재가 없습니다." />

          <div className={styles.saveBar}>
            <button type="button" className={styles.btnDanger} onClick={save} disabled={!!loading}>
              {loading === 'save' ? '저장 시도 중…' : '저장 실행 (차단 확인용)'}
            </button>
            {saveMsg && (
              <span className={saveMsg.status === 200 ? styles.okMsg : styles.warn}>
                HTTP {saveMsg.status} · {saveMsg.code} — {saveMsg.text}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

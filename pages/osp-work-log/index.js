// 외주공정 작업 시작/종료 로그 — 등록 화면 (KSYSTEM 로그인 필수, 업체별 격리).
// 작업목록은 서버 /api/osp-work-log/worklist(세션 필수·custSeq 스코핑·금액 미반환)에서 받는다.
// 벤더 세션은 자기 업체 행만. me prop은 getServerSideProps(SSR 가드)가 공급. 쓰기는 게이트+소유권으로 보호됨.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./OspWorkLog.module.css";

const PROCS = [{ v: 256, n: "가공" }, { v: 257, n: "열처리" }, { v: 258, n: "연삭" }];
const PAUSE_REASONS = ["점심", "휴식", "타작업", "퇴근", "기타"];
const fmtMin = (m) => (m == null ? "-" : m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`);
const nowLocalInput = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
// DB StartTime/EndTime(ISO 문자열 또는 Date) → datetime-local 입력값("YYYY-MM-DDTHH:mm") 변환.
const toLocalInput = (v) => {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d.getTime())) return "";
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

// ── [시작] 모달 (수량+시각) → POST start ─────────────────────
function StartModal({ target, onClose, onDone }) {
  const [qty, setQty] = useState("");
  const [startTime, setStartTime] = useState(nowLocalInput());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(null);
  if (!target) return null;
  const submit = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/osp-work-log/start", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planNo: target.prodPlanNo, wanNo: target.wanNo, proc: target.proc,
          qty: Number(qty), startTime, note,
        }),
      }).then(r => r.json());
      if (res.ok) { onDone(); onClose(); }
      else setMsg(res.gated ? "쓰기 비활성(게이트 OFF)" : (res.error || "실패"));
    } catch (e) {
      setMsg("요청 실패: " + (e && e.message ? e.message : "네트워크 오류"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.overlay} onMouseDown={onClose}>
      <div className={styles.modal} onMouseDown={e => e.stopPropagation()}>
        <h3>작업 시작 — {target.procName} · {target.prodPlanNo}</h3>
        <label>수량 <input type="number" min="1" value={qty} onChange={e => setQty(e.target.value)} /></label>
        <label>시작시각 <input type="datetime-local" value={startTime} onChange={e => setStartTime(e.target.value)} /></label>
        <label>비고 <input value={note} onChange={e => setNote(e.target.value)} /></label>
        {msg && <p className={styles.err}>{msg}</p>}
        <div className={styles.modalActions}>
          <button disabled={busy || !(Number(qty) > 0)} onClick={submit}>시작</button>
          <button onClick={onClose}>취소</button>
        </div>
      </div>
    </div>
  );
}

// ── 세션 이력 패널 ([종료]/[편집]/삭제) ──────────────────────────
function SessionPanel({ target, onClose, onDone }) {
  const [rows, setRows] = useState([]); const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [eQty, setEQty] = useState(""); const [eStart, setEStart] = useState(""); const [eEnd, setEEnd] = useState("");
  const [ending, setEnding] = useState(null);
  const [endTime, setEndTime] = useState("");
  const [pausing, setPausing] = useState(null);
  const [reason, setReason] = useState("점심");
  const reload = useCallback(async () => {
    const r = await fetch(`/api/osp-work-log/sessions?companySeq=1&planNo=${encodeURIComponent(target.prodPlanNo)}&proc=${target.proc}`).then(x => x.json());
    setRows(r.ok ? r.data.rows : []);
  }, [target]);
  useEffect(() => { reload(); }, [reload]);
  if (!target) return null;
  const post = async (path, body) => {
    setBusy(true);
    try {
      const r = await fetch(`/api/osp-work-log/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(x => x.json());
      if (r.ok) { await reload(); onDone(); } else alert(r.gated ? "쓰기 비활성(게이트 OFF)" : (r.error || "실패"));
      return r;
    } catch (e) { alert("요청 실패: " + (e && e.message ? e.message : "네트워크 오류")); return { ok: false }; }
    finally { setBusy(false); }
  };
  const stateLabel = { active: "진행중", paused: "일시중단", done: "완료" };
  const startEdit = (s) => { setEditing(s.LogSeq); setEQty(String(s.Qty)); setEStart(toLocalInput(s.StartTime)); setEEnd(toLocalInput(s.EndTime)); };
  const saveEdit = async (s) => { const r = await post("update", { logSeq: s.LogSeq, qty: Number(eQty), startTime: eStart, endTime: eEnd || null }); if (r && r.ok) setEditing(null); };
  const openEnd = (s) => { setEnding(s.LogSeq); setEndTime(nowLocalInput()); };
  const doEnd = async (s) => { const r = await post("end", { logSeq: s.LogSeq, endTime }); if (r && r.ok) setEnding(null); };
  const openPause = (s) => { setPausing(s.LogSeq); setReason("점심"); };
  const doPause = async (s) => { const r = await post("pause", { logSeq: s.LogSeq, reason }); if (r && r.ok) setPausing(null); };
  return (
    <div className={styles.overlay} onMouseDown={onClose}>
      <div className={styles.panel} onMouseDown={e => e.stopPropagation()}>
        <h3>세션 이력 — {target.procName} · {target.prodPlanNo}</h3>
        <table className={styles.sessTable}>
          <thead><tr><th>수량</th><th>시작</th><th>종료</th><th>실작업</th><th>상태</th><th></th></tr></thead>
          <tbody>{rows.map(s => (
            editing === s.LogSeq ? (
              <tr key={s.LogSeq}>
                <td><input type="number" min="1" className={styles.editInput} value={eQty} onChange={e => setEQty(e.target.value)} /></td>
                <td><input type="datetime-local" className={styles.editInput} value={eStart} onChange={e => setEStart(e.target.value)} /></td>
                <td><input type="datetime-local" className={styles.editInput} value={eEnd} onChange={e => setEEnd(e.target.value)} /></td>
                <td>-</td><td>-</td>
                <td>
                  <button disabled={busy || !(Number(eQty) > 0) || !eStart} onClick={() => saveEdit(s)}>저장</button>
                  <button disabled={busy} onClick={() => setEditing(null)}>취소</button>
                </td>
              </tr>
            ) : (
              <tr key={s.LogSeq}>
                <td>{s.Qty}</td><td>{s.StartTime}</td><td>{s.EndTime || "-"}</td>
                <td>{fmtMin(s.actualWorkMinutes)}</td>
                <td>{stateLabel[s.state] || s.state}{s.pauses && s.pauses.length ? ` (중단 ${s.pauses.length})` : ""}</td>
                <td>
                  {s.state === "active" && <button disabled={busy} onClick={() => openPause(s)}>일시중단</button>}
                  {s.state === "paused" && <button disabled={busy} onClick={() => post("resume", { logSeq: s.LogSeq })}>재개</button>}
                  {s.state !== "done" && <button disabled={busy} onClick={() => openEnd(s)}>종료</button>}
                  <button disabled={busy} onClick={() => startEdit(s)}>편집</button>
                  <button disabled={busy} onClick={() => post("delete", { logSeq: s.LogSeq })}>삭제</button>
                </td>
              </tr>
            )
          ))}</tbody>
        </table>
        {ending != null && (
          <div className={styles.inlineForm}>
            <span>종료시각</span>
            <input type="datetime-local" value={endTime} onChange={e => setEndTime(e.target.value)} />
            <button disabled={busy || !endTime} onClick={() => doEnd(rows.find(x => x.LogSeq === ending))}>종료 확정</button>
            <button disabled={busy} onClick={() => setEnding(null)}>취소</button>
          </div>
        )}
        {pausing != null && (
          <div className={styles.inlineForm}>
            <span>중단 사유</span>
            <select value={reason} onChange={e => setReason(e.target.value)}>
              {PAUSE_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <button disabled={busy} onClick={() => doPause(rows.find(x => x.LogSeq === pausing))}>중단</button>
            <button disabled={busy} onClick={() => setPausing(null)}>취소</button>
          </div>
        )}
        <button onClick={onClose}>닫기</button>
      </div>
    </div>
  );
}

export default function OspWorkLogPage({ me }) {
  const [worklistRows, setWorklistRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [fModel, setFModel] = useState("전체");
  const [fPart, setFPart] = useState("전체");
  const [fProc, setFProc] = useState(0);
  const [fCust, setFCust] = useState("전체");
  const [startTarget, setStartTarget] = useState(null); // {prodPlanNo,proc,wanNo,...}
  const [sessTarget, setSessTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const r = await fetch("/api/osp-work-log/worklist?companySeq=1").then(x => x.json());
      if (!r.ok) throw new Error(r.error || "작업목록 오류");
      setWorklistRows(r.data.rows || []);
    } catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const worklist = worklistRows;

  const rows = useMemo(() => worklist
    .filter(r => (fModel === "전체" || r.model === fModel))
    .filter(r => (fPart === "전체" || r.part === fPart))
    .filter(r => (!fProc || r.proc === fProc))
    .filter(r => (fCust === "전체" || r.vendorName === fCust))
    .sort((a, b) => (b.activeCount - a.activeCount) || String(a.prodPlanNo).localeCompare(b.prodPlanNo)),
    [worklist, fModel, fPart, fProc, fCust]);

  const models = useMemo(() => Array.from(new Set(worklist.map(r => r.model))).sort((a, b) => String(a).localeCompare(String(b), "ko-KR")), [worklist]);
  const parts = useMemo(() => Array.from(new Set(worklist.map(r => r.part))).sort((a, b) => String(a).localeCompare(String(b), "ko-KR")), [worklist]);
  const custs = useMemo(() => Array.from(new Set(worklist.map(r => r.vendorName).filter(Boolean))).sort((a, b) => String(a).localeCompare(String(b), "ko-KR")), [worklist]);

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.headerContent}>
          <div className={styles.headerLeft}>
            <div>
              <h1 className={styles.title}>외주공정 작업 시작/종료 로그</h1>
              <p className={styles.subtitle}>OSP Work Log · 가공 · 열처리 · 연삭</p>
            </div>
          </div>
          <div className={styles.headerRight}>
            <button onClick={load} disabled={loading} className={`${styles.btn} ${styles.btnPrimary}`}>
              {loading ? "조회중..." : "새로고침"}
            </button>
            <span className={styles.filterLabel}>
              로그인: {me.scoped ? me.custName : '전체(내부)'}{me.userName ? ` · ${me.userName}` : ''}
            </span>
            <button className={styles.btn} onClick={async () => { await fetch('/api/erp/auth/logout', { method: 'POST' }); window.location.href = '/erp/login?returnTo=/osp-work-log'; }}>로그아웃</button>
            <div className={styles.badge}>KSYSTEM</div>
          </div>
        </div>
      </header>

      <div className={styles.filterBar}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>기종</span>
          <select className={styles.select} value={fModel} onChange={e => setFModel(e.target.value)}>
            <option value="전체">전체 ({models.length})</option>
            {models.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>부품</span>
          <select className={styles.select} value={fPart} onChange={e => setFPart(e.target.value)}>
            <option value="전체">전체</option>
            {parts.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>공정</span>
          <select className={styles.select} value={fProc} onChange={e => setFProc(Number(e.target.value))}>
            <option value={0}>전체</option>
            {PROCS.map(p => <option key={p.v} value={p.v}>{p.n}</option>)}
          </select>
        </div>
        {!me.scoped && (
          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>외주처</span>
            <select className={styles.select} value={fCust} onChange={e => setFCust(e.target.value)}>
              <option value="전체">전체 ({custs.length})</option>
              {custs.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>표시 {rows.length}건 / 전체 {worklist.length}건</span>
        </div>
      </div>

      {err && (
        <div className={styles.errorContainer}>
          <div className={styles.errorBox}>
            <p className={styles.errorMessage}>{err}</p>
            <button onClick={load} disabled={loading} className={styles.retryBtn}>재시도</button>
          </div>
        </div>
      )}

      <div className={styles.tableContainer}>
        {loading ? (
          <div className={styles.loadingBox}><p className={styles.loadingText}>데이터를 불러오는 중...</p></div>
        ) : rows.length === 0 ? (
          <div className={styles.tableWrapper}>
            <div className={styles.noData}>
              <p className={styles.noDataTitle}>표시할 작업이 없습니다</p>
              <p className={styles.noDataText}>기종/부품/공정 필터를 변경해 보세요</p>
            </div>
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>기종</th>
                    <th>연삭품번</th>
                    <th>부품</th>
                    <th>공정</th>
                    <th>생산계획번호</th>
                    <th>작업지시</th>
                    <th>진행대기</th>
                    <th>진행중</th>
                    <th>일시중단</th>
                    <th>완료</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={`${r.wanNo}-${r.proc}-${r.prodPlanNo}`} className={i % 2 === 0 ? styles.rowEven : styles.rowOdd}>
                      <td>{r.model}</td>
                      <td>{r.wanNo}</td>
                      <td>{r.part}</td>
                      <td>{r.procName}</td>
                      <td>{r.prodPlanNo}</td>
                      <td>{r.workOrderNo || "-"}</td>
                      <td className={styles.numCell}>{r.pendingQty.toLocaleString("ko-KR")}</td>
                      <td className={styles.numCell}>
                        {r.activeCount > 0 ? <span className={styles.activeBadge}>{r.activeCount} ({r.activeQty})</span> : "-"}
                      </td>
                      <td className={styles.numCell}>
                        {r.pausedCount > 0 ? <span className={styles.pausedBadge}>{r.pausedCount} ({r.pausedQty})</span> : "-"}
                      </td>
                      <td className={styles.numCell}>
                        {r.doneCount > 0 ? <span className={styles.doneBadge}>{r.doneCount} ({r.doneQty})</span> : "-"}
                      </td>
                      <td className={styles.actionCell}>
                        {r.locked
                          ? <span className={styles.lockBadge}>🔒 생산실적 완료</span>
                          : <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnPrimary}`} onClick={() => setStartTarget(r)}>시작</button>}
                        <button className={`${styles.btn} ${styles.btnSmall} ${styles.btnSecondary}`} onClick={() => setSessTarget(r)}>종료/이력</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {startTarget && <StartModal target={startTarget} onClose={() => setStartTarget(null)} onDone={load} />}
      {sessTarget && <SessionPanel target={sessTarget} onClose={() => setSessTarget(null)} onDone={load} />}
    </div>
  );
}

export async function getServerSideProps({ req }) {
  const { requireSession } = await import('../../lib/erp/reqSession.mjs');
  const { resolveScope } = await import('../../lib/erp/ospScope.mjs');
  const sess = requireSession(req);
  const scope = resolveScope(sess);
  if (!scope.authed) {
    return { redirect: { destination: '/erp/login?returnTo=/osp-work-log', permanent: false } };
  }
  let custName = '전체';
  if (scope.scoped) {
    const { getPool } = await import('../../lib/db.mjs');
    const pool = await getPool();
    const r = await pool.request()
      .input('co', Number(sess.companySeq || 1))
      .input('c', Number(scope.custSeq))
      .query('SELECT TOP 1 CustName FROM _TDACust WHERE CompanySeq=@co AND CustSeq=@c');
    custName = (r.recordset[0] && r.recordset[0].CustName) || String(scope.custSeq);
  }
  return { props: { me: { userName: sess.userName || '', scoped: scope.scoped, custSeq: scope.custSeq, custName } } };
}

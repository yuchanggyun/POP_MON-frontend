// ② 호기 상세 — 회의록 §1-2 개발 미확정件 표에 대응. 구분(하부/유압/전장)별 관리그룹.
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { classifyPrepState, buildManageGroupName, pendingReasonFromItemNo, prepStatusLabel, PREP_STATE } from '../../lib/specPrepCodes.mjs';
import EditPanel from './EditPanel';
import s from './BomHubPrep.module.css';

export default function UnitDetail({ bizUnit, specSeq, unit, onBack }) {
  const [rows, setRows] = useState([]);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [kind, setKind] = useState('');
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const detailReqSeq = useRef(0);

  const reload = useCallback(() => {
    const seq = ++detailReqSeq.current; // 이 요청의 토큰 — 응답 도착 시 최신 요청만 상태 반영
    setError('');
    fetch(`/api/bom-hub-prep/unit-detail?bizUnit=${bizUnit}&specSeq=${specSeq}&orderInfoSeq=${unit.OrderInfoSeq}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== detailReqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) setRows(j.data.rows || []); else setError(j.error);
      })
      .catch(() => {
        if (seq !== detailReqSeq.current) return;
        setError('호기 상세 조회 실패');
      });
  }, [bizUnit, specSeq, unit.OrderInfoSeq]);

  useEffect(() => { reload(); }, [reload]);

  const kinds = useMemo(
    () => [...new Set(rows.map((r) => r.GroupKindName).filter(Boolean))], [rows]);

  const view = useMemo(() => rows.filter((r) => {
    if (kind && r.GroupKindName !== kind) return false;
    if (pendingOnly && classifyPrepState(r) !== PREP_STATE.PU_PENDING) return false;
    return true;
  }), [rows, kind, pendingOnly]);

  return (
    <div className={s.detailWrap}>
      <section className={s.detailMain}>
        <div className={s.toolbar}>
          <button className={s.back} onClick={onBack}>← 호기 목록</button>
          <strong className={s.serial}>{unit.ModelName} {unit.SerialNo}</strong>
          <span className={s.area}>{unit.SalesArea}</span>
          <select className={s.select} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">구분 전체</option>
            {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <label className={s.check}>
            <input type="checkbox" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} />
            구매 미조치만
          </label>
          <span className={s.count}>{view.length}행</span>
        </div>
        {error && <p className={s.error}>{error}</p>}
        <table className={s.table}>
          <thead>
            <tr><th>구분</th><th>관리그룹</th><th>설명</th><th>사양품번</th><th>사유</th><th>상태</th><th>입력</th><th>최근 변경</th></tr>
          </thead>
          <tbody>
            {view.map((r) => {
              const st = classifyPrepState(r);
              // ⚠️ 품번 칸에는 실존 품번만. ItemNo의 비-품번 텍스트는 '사유'로 (spec §2.5)
              const reason = pendingReasonFromItemNo(r);
              return (
                <tr key={r.SpecSerl} className={s.row} onClick={() => setSelected({ ...r, OrderInfoSeq: unit.OrderInfoSeq })}>
                  <td>{r.GroupKindName}</td>
                  <td>{buildManageGroupName(r.ControlNo, r.ManageCodeName)}</td>
                  <td>{r.SpecDetailNameK || r.SpecDetailName}</td>
                  <td>{Number(r.IsRealItem) === 1 ? r.ItemNo : ''}</td>
                  <td className={s.reason} title={r.PendingReason || reason}>{r.PendingReason || reason}</td>
                  <td>
                    {st === PREP_STATE.DONE && <span className={s.badgeOk}>완료</span>}
                    {st === PREP_STATE.PU_PENDING && <span className={s.badgePending}>구매 미조치</span>}
                    {st === PREP_STATE.NO_ITEM && <span className={s.badgeNone}>사양품번 미제공</span>}
                  </td>
                  <td>{prepStatusLabel(r.PrepStatus)}</td>
                  <td>{r.LastDateTime ? String(r.LastDateTime).slice(0, 10) : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      {selected && (
        <EditPanel
          bizUnit={bizUnit} specSeq={specSeq} row={selected}
          onClose={() => setSelected(null)}
          onSaved={() => { setSelected(null); reload(); }}
        />
      )}
    </div>
  );
}

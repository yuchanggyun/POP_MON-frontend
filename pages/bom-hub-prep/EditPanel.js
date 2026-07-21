// 관리그룹 행 편집 패널 — 상태·사유·회신·담당·기한 입력 + 이력 타임라인 + ← 복사.
import { useState, useEffect, useRef } from 'react';
import { PREP_STATUS, assemblePendingChain } from '../../lib/specPrepCodes.mjs';
import s from './BomHubPrep.module.css';

export default function EditPanel({ bizUnit, specSeq, row, onClose, onSaved }) {
  const [form, setForm] = useState({ prepStatus: '', pendingReason: '', replyNote: '', ownerUserSeq: '', dueDate: '' });
  const [log, setLog] = useState([]);
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const reqSeq = useRef(0);

  useEffect(() => {
    // 행이 바뀌면 현재값으로 폼 초기화 (조회 결과의 PrepItem 값)
    setForm({
      prepStatus: row.PrepStatus ?? '',
      pendingReason: row.PendingReason ?? '',
      replyNote: row.ReplyNote ?? '',
      ownerUserSeq: row.OwnerUserSeq ?? '',
      dueDate: row.DueDate ?? '',
    });
    setMsg('');
    const seq = ++reqSeq.current;
    fetch(`/api/bom-hub-prep/item-log?orderInfoSeq=${row.OrderInfoSeq}&specSerl=${row.SpecSerl}`)
      .then((r) => r.json())
      .then((j) => { if (seq === reqSeq.current && j.ok) setLog(j.data.rows || []); })
      .catch(() => {});
  }, [row.OrderInfoSeq, row.SpecSerl]);

  const reasonChain = assemblePendingChain(
    log.filter((l) => l.FieldName === 'PendingReason'));

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setSaving(true); setMsg('');
    try {
      const res = await fetch('/api/bom-hub-prep/save-item', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderInfoSeq: row.OrderInfoSeq, specSerl: row.SpecSerl, ...form }),
      });
      const j = await res.json();
      if (j.ok) { setMsg(`저장됨 (이력 ${j.data.changed}건)`); onSaved?.(); }
      else setMsg(`실패: ${j.error}`);
    } catch { setMsg('저장 실패'); }
    finally { setSaving(false); }
  };

  const copyChain = () => { if (reasonChain) navigator.clipboard?.writeText(reasonChain); };

  return (
    <aside className={s.panel}>
      <div className={s.panelHead}>
        <strong>{row.GroupKindName} · {row.ControlNo} {row.SpecDetailNameK || row.SpecDetailName}</strong>
        <button className={s.back} onClick={onClose}>닫기 ✕</button>
      </div>

      <label className={s.field}>상태
        <select value={form.prepStatus} onChange={set('prepStatus')}>
          <option value="">(미지정)</option>
          {PREP_STATUS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      <label className={s.field}>미확정 사유
        <textarea rows={3} value={form.pendingReason} onChange={set('pendingReason')} maxLength={1000} />
      </label>
      <label className={s.field}>회신
        <textarea rows={2} value={form.replyNote} onChange={set('replyNote')} maxLength={1000} />
      </label>
      <label className={s.field}>담당(UserSeq)
        <input value={form.ownerUserSeq} onChange={set('ownerUserSeq')} inputMode="numeric" placeholder="예: 603" />
      </label>
      <label className={s.field}>기한(YYYYMMDD)
        <input value={form.dueDate} onChange={set('dueDate')} inputMode="numeric" placeholder="20260721" />
      </label>

      <div className={s.panelActions}>
        <button className={s.saveBtn} disabled={saving} onClick={save}>{saving ? '저장중…' : '저장'}</button>
        {msg && <span className={s.msg}>{msg}</span>}
      </div>

      {reasonChain && (
        <div className={s.chainBox}>
          <span className={s.chainText}>{reasonChain}</span>
          <button className={s.copyBtn} onClick={copyChain}>← 복사</button>
        </div>
      )}

      <div className={s.timeline}>
        <div className={s.timelineHead}>이력 {log.length}건</div>
        {log.map((l, i) => (
          <div key={i} className={s.logRow}>
            <span className={s.logField}>{l.FieldName}</span>
            <span className={s.logVal}>{(l.OldValue || '∅')} → {(l.NewValue || '∅')}</span>
            <span className={s.logMeta}>#{l.UserSeq} · {String(l.ChangeDateTime).slice(0, 10)}</span>
          </div>
        ))}
      </div>
    </aside>
  );
}

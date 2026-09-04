// ItemsPanel — 3단계 위저드 ①: 붐 8품목 등록(_SDAItemUploadCheck_WEB/…Save_WEB, action='items').
// 미리보기 표(Sort·품번·품명·자산구분·표준유형키)는 서버와 동일한 순수 규칙(cpBoomRules.boomItems)을
// 클라이언트에서 그대로 계산해 보여준다(네트워크 없이 즉시 표시) — "미리보기(dry-run)" 버튼은 이 계산과는
// 별개로 실제 POST dryRun:true 호출로 서버 검증(게이트·중복 등)을 받는 것이며, 그 성공 후에만 "등록"이
// 활성화된다(브리프 Step2 "dry-run 선행 강제").
import { useState } from 'react';
import styles from './CpBoomFab.module.css';
import { boomItems } from '../../lib/cpBoomRules.mjs';

const PREVIEW_COLS = [
  { key: 'sort', label: 'Sort' },
  { key: 'item_no', label: '품번' },
  { key: 'item_name', label: '품명' },
  { key: 'asset_seq', label: '자산구분' },
  { key: 'std_key', label: '표준유형키' },
];

function safeBoomItems(boomCode, modelName) {
  if (!boomCode || !modelName) return { ok: false, rows: [], error: null };
  try {
    return { ok: true, rows: boomItems(boomCode, modelName), error: null };
  } catch (e) {
    return { ok: false, rows: [], error: e?.message ?? String(e) };
  }
}

export default function ItemsPanel({
  locked, done, boomCode, modelName,
  preview, onPreview, onRegister, onRollback,
  registeredRows, writeEnabled, busy,
}) {
  const [confirmRollback, setConfirmRollback] = useState(false);
  const calc = safeBoomItems(boomCode, modelName);
  const previewOk = preview?.ok === true && preview?.dryRun === true;
  const previewFailed = !!preview && preview.ok === false;
  const canPreview = !locked && calc.ok && !busy;
  const canRegister = !locked && writeEnabled && previewOk && !busy;

  const status = done ? '등록됨' : '미등록';
  const statusClass = done ? styles.statusRegistered : styles.statusUnregistered;

  return (
    <div className={`${styles.stepPane} ${locked ? styles.stepPaneLocked : ''}`}>
      <div className={styles.stepHeader}>
        <span className={styles.stepTitle}>
          <span className={styles.stepNumber}>1</span>
          품목 등록
          <span className={statusClass}>{status}</span>
        </span>
        <span className={styles.stepActions}>
          <button className={styles.toolBtn} disabled={!canPreview} onClick={onPreview}>미리보기(dry-run)</button>
          <button className={styles.primaryBtn} disabled={!canRegister} onClick={onRegister}>등록</button>
        </span>
      </div>
      <div className={styles.stepBody}>
        {locked && <div className={styles.empty}>기종을 먼저 선택하세요</div>}
        {!locked && calc.error && <div className={styles.error}>{calc.error}</div>}
        {!locked && calc.ok && (
          <table className={styles.grid}>
            <thead><tr>{PREVIEW_COLS.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
            <tbody>
              {calc.rows.map((r) => (
                <tr key={r.sort}>
                  {PREVIEW_COLS.map((c) => (
                    <td key={c.key} className={typeof r[c.key] === 'number' ? styles.num : undefined}>
                      {String(r[c.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {previewFailed && (
          <div className={styles.error}>미리보기 실패: {preview.message ?? preview.error ?? preview.code}</div>
        )}
        {previewOk && <div className={styles.previewOk}>미리보기 통과 — 등록 가능</div>}

        {done && (
          <div className={styles.resultBlock}>
            <div className={styles.resultTitle}>등록 결과(ItemSeq)</div>
            <table className={styles.grid}>
              <thead><tr><th>품번</th><th>ItemSeq</th></tr></thead>
              <tbody>
                {(registeredRows ?? []).map((r, i) => (
                  <tr key={r.ItemSeq ?? i}>
                    <td>{r.ItemNo ?? ''}</td>
                    <td className={styles.num}>{r.ItemSeq ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!confirmRollback && (
              <button className={styles.dangerBtn} disabled={!writeEnabled || busy}
                onClick={() => setConfirmRollback(true)}>원복</button>
            )}
            {confirmRollback && (
              <span className={styles.confirmInline}>
                정말 삭제?
                <button className={styles.dangerBtn} disabled={busy}
                  onClick={() => { setConfirmRollback(false); onRollback(); }}>예</button>
                <button className={styles.toolBtn} onClick={() => setConfirmRollback(false)}>취소</button>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ItemsPanel — 3단계 위저드 ①: 붐 8품목 등록(_SDAItemUploadCheck_WEB/…Save_WEB, action='items').
// 미리보기 표(Sort·품번·품명·자산구분·표준유형키)는 서버와 동일한 순수 규칙(cpBoomRules.boomItems)을
// 클라이언트에서 그대로 계산해 보여준다(네트워크 없이 즉시 표시) — "미리보기(dry-run)" 버튼은 이 계산과는
// 별개로 실제 POST dryRun:true 호출로 서버 검증(게이트·중복 등)을 받는 것이며, 그 성공 후에만 "등록"이
// 활성화된다(브리프 Step2 "dry-run 선행 강제").
import { useState } from 'react';
import styles from './CpBoomFab.module.css';
import { boomItems } from '../../lib/cpBoomRules.mjs';
import { isPreviewValid } from '../../lib/cpBoomFabPreview.mjs';

/** I-5(리뷰) — 확인 문구에 쓸 "선두 3 + 외 n건" 대표 라벨. rows 가 3건 이하면 전부 나열한다. */
function repLabel(labels) {
  const list = (labels ?? []).filter(Boolean);
  if (list.length === 0) return '';
  if (list.length <= 3) return list.join(', ');
  return `${list.slice(0, 3).join(', ')} 외 ${list.length - 3}건`;
}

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
  // C-1(리뷰) — canRegister 는 "미리보기를 한 번 통과했다"가 아니라 "지금 이 boomCode/modelName 에
  // 대해" 통과했는지를 봐야 한다. 이 화면에서 boomCode/modelName 은 기종 선택으로만 바뀌고 기종이
  // 바뀌면 패널이 통째로 리마운트되므로(index.js key) 실질 위험은 낮지만, 판정 로직 자체는
  // 다른 두 패널과 동일하게 입력 서명 대조로 통일한다.
  const previewOk = isPreviewValid(preview, 'items', { boomCode, modelName });
  const previewFailed = !!preview && preview.ok === false;
  const canPreview = !locked && calc.ok && !busy;
  const canRegister = !locked && writeEnabled && previewOk && !busy;

  const status = done ? '등록됨' : '미등록';
  const statusClass = done ? styles.statusRegistered : styles.statusUnregistered;
  const rollbackTargets = (registeredRows ?? []).map((r) => r.ItemSeq).filter((v) => Number.isInteger(v));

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
              // N-5(리뷰) — 대상이 0건이면 onRollback() 이 조기 return 으로 조용히 무시하기만 했다
              // (SerialsPanel 은 이미 이 체크가 있어 비대칭이었다). 버튼 자체를 비활성화한다.
              <button className={styles.dangerBtn} disabled={!writeEnabled || busy || rollbackTargets.length === 0}
                onClick={() => setConfirmRollback(true)}>원복</button>
            )}
            {confirmRollback && (
              <span className={styles.confirmInline}>
                정말 삭제? ({rollbackTargets.length}건 — {repLabel((registeredRows ?? []).map((r) => r.ItemNo))})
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

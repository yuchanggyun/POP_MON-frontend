// SerialsPanel — 3단계 위저드 ③: 호기 자동생성(EVDM_SPDProcItemAutoCreate*_WEB, action='serials'/'serialsDelete').
// 조회 SP(EVDM_SPDProcItemAutoCreateQuery_WEB) 응답 컬럼이 이 리뷰 범위(P2 API 계약)에 정본 열거되지
// 않아, 결과 표는 MasterPane.js(bom-hub-mgmt) 관행대로 동적 컬럼(첫 행 키)으로 렌더링한다 — 존재하지
// 않는 컬럼명을 하드코딩해 오표시하는 위험을 피한다. 삭제 대상 ItemSeq만 확정 계약(brief)이라 그 필드는
// 별도로 안전 파싱한다.
import { useState } from 'react';
import styles from './CpBoomFab.module.css';

const SERIAL_RE = /^\d{4}$/;

export default function SerialsPanel({
  locked, set, preview, onPreview, onRegister, onDelete,
  createdRows, writeEnabled, busy,
}) {
  const [serialFrom, setSerialFrom] = useState('');
  const [serialTo, setSerialTo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const validRange = SERIAL_RE.test(serialFrom) && SERIAL_RE.test(serialTo);
  const previewOk = preview?.ok === true && preview?.dryRun === true;
  const previewFailed = !!preview && preview.ok === false;
  const canPreview = !locked && validRange && !!set?.setM && !busy;
  const canRegister = !locked && writeEnabled && previewOk && !busy;

  const done = Array.isArray(createdRows) && createdRows.length > 0;
  const status = done ? '등록됨' : '미등록';
  const statusClass = done ? styles.statusRegistered : styles.statusUnregistered;

  const cols = done ? Object.keys(createdRows[0]) : [];
  const itemSeqs = done ? createdRows.map((r) => r.ItemSeq).filter((v) => Number.isInteger(v)) : [];

  const digitsOnly = (v) => v.replace(/\D/g, '').slice(0, 4);

  return (
    <div className={`${styles.stepPane} ${locked ? styles.stepPaneLocked : ''}`}>
      <div className={styles.stepHeader}>
        <span className={styles.stepTitle}>
          <span className={styles.stepNumber}>3</span>
          호기 등록
          <span className={statusClass}>{status}</span>
        </span>
        <span className={styles.stepActions}>
          <button className={styles.toolBtn} disabled={!canPreview} onClick={() => onPreview(serialFrom, serialTo)}>미리보기(dry-run)</button>
          <button className={styles.primaryBtn} disabled={!canRegister} onClick={() => onRegister(serialFrom, serialTo)}>등록</button>
        </span>
      </div>
      <div className={styles.stepBody}>
        {locked && <div className={styles.empty}>세트를 먼저 등록하세요</div>}
        {!locked && (
          <>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>호기 From / To (4자리)</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="text" maxLength={4} value={serialFrom} placeholder="0001"
                  onChange={(e) => setSerialFrom(digitsOnly(e.target.value))} />
                <span>~</span>
                <input type="text" maxLength={4} value={serialTo} placeholder="0001"
                  onChange={(e) => setSerialTo(digitsOnly(e.target.value))} />
              </div>
            </div>
            {!validRange && (serialFrom || serialTo) && <div className={styles.error}>호기는 4자리 숫자로 입력하세요</div>}
            {!set?.setM && <div className={styles.empty}>세트가 등록되어 있어야 호기를 생성할 수 있습니다</div>}

            {previewFailed && (
              <div className={styles.error}>미리보기 실패: {preview.message ?? preview.error ?? preview.code}</div>
            )}
            {previewOk && (
              <div className={styles.previewOk}>미리보기 통과({(preview.rows ?? []).length}행) — 등록 가능</div>
            )}

            {done && (
              <div className={styles.resultBlock}>
                <div className={styles.resultTitle}>생성된 호기 품번({createdRows.length}행)</div>
                <table className={styles.grid}>
                  <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>
                    {createdRows.map((r, i) => (
                      <tr key={r.ItemSeq ?? i}>
                        {cols.map((c) => (
                          <td key={c} className={typeof r[c] === 'number' ? styles.num : undefined}>{String(r[c] ?? '')}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!confirmDelete && (
                  <button className={styles.dangerBtn} disabled={!writeEnabled || busy || itemSeqs.length === 0}
                    onClick={() => setConfirmDelete(true)}>호기 삭제</button>
                )}
                {confirmDelete && (
                  <span className={styles.confirmInline}>
                    정말 삭제?
                    <button className={styles.dangerBtn} disabled={busy}
                      onClick={() => { setConfirmDelete(false); onDelete(itemSeqs); }}>예</button>
                    <button className={styles.toolBtn} onClick={() => setConfirmDelete(false)}>취소</button>
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

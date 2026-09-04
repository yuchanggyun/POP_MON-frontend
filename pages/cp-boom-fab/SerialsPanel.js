// SerialsPanel — 3단계 위저드 ③: 호기 자동생성(EVDM_SPDProcItemAutoCreate*_WEB, action='serials'/'serialsDelete').
// 조회 SP(EVDM_SPDProcItemAutoCreateQuery_WEB) 응답 컬럼이 이 리뷰 범위(P2 API 계약)에 정본 열거되지
// 않아, 결과 표는 MasterPane.js(bom-hub-mgmt) 관행대로 동적 컬럼(첫 행 키)으로 렌더링한다 — 존재하지
// 않는 컬럼명을 하드코딩해 오표시하는 위험을 피한다. 삭제 대상 ItemSeq만 확정 계약(brief)이라 그 필드는
// 별도로 안전 파싱한다.
import { useState } from 'react';
import styles from './CpBoomFab.module.css';
import { isPreviewValid } from '../../lib/cpBoomFabPreview.mjs';

const SERIAL_RE = /^\d{4}$/;
const SERIALS_DELETE_MAX = 64; // I-3(리뷰) — validateSerialsDeletePayload(cpBoomFabApi.mjs:249)의 1~64건 상한과 동기

/** I-5(리뷰) — 확인 문구에 쓸 "선두 3 + 외 n건" 대표 라벨. rows 가 3건 이하면 전부 나열한다. */
function repLabel(labels) {
  const list = (labels ?? []).filter(Boolean);
  if (list.length === 0) return '';
  if (list.length <= 3) return list.join(', ');
  return `${list.slice(0, 3).join(', ')} 외 ${list.length - 3}건`;
}

export default function SerialsPanel({
  locked, set, preview, onPreview, onRegister, onDelete,
  createdRows, writeEnabled, busy,
}) {
  const [serialFrom, setSerialFrom] = useState('');
  const [serialTo, setSerialTo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const validRange = SERIAL_RE.test(serialFrom) && SERIAL_RE.test(serialTo);
  // C-1a(리뷰, 가장 위험한 경우) — 미리보기 통과 후 From/To 를 바꿔도 previewOk 가 true 로 남으면
  // "지금" 입력이 아닌 옛 범위로 검증됐던 미리보기가 새 범위의 실쓰기를 승인해 버린다. seq(=현재
  // 세트)까지 포함해 서명을 대조하므로 세트가 삭제·재생성돼도(C-1b) 자동으로 무효가 된다.
  const previewOk = isPreviewValid(preview, 'serials', { seq: set?.setM?.Seq, serialFrom, serialTo });
  const previewFailed = !!preview && preview.ok === false;
  const canPreview = !locked && validRange && !!set?.setM && !busy;
  const canRegister = !locked && writeEnabled && previewOk && !busy;

  const done = Array.isArray(createdRows) && createdRows.length > 0;
  const status = done ? '등록됨' : '미등록';
  const statusClass = done ? styles.statusRegistered : styles.statusUnregistered;

  const cols = done ? Object.keys(createdRows[0]) : [];
  // I-5(리뷰) — 표는 createdRows 전체를 보여주지만 실제 삭제 대상은 ItemSeq 가 정수인 행뿐이다.
  // 필터가 일부를 떨어뜨리면(예: 서버가 부모행에 ItemSeq 를 안 실어 보내는 경우) 표시와 실제 삭제
  // 대상이 조용히 달라져 부분 삭제=고아 잔존으로 이어진다(REHEARSAL _TDAItemUnit 8행 고아 사고 계열).
  // 여기서는 그 괴리를 감지해 경고하고, 괴리가 있으면 삭제 자체를 막는다.
  const deleteTargetRows = done ? createdRows.filter((r) => Number.isInteger(r.ItemSeq)) : [];
  const itemSeqs = deleteTargetRows.map((r) => r.ItemSeq);
  const itemSeqsMismatch = done && itemSeqs.length !== createdRows.length;
  // I-3(리뷰) — 생성 상한(500행)과 삭제 상한(64건, validateSerialsDeletePayload)이 비대칭이다.
  // 9호기(부모1+자식7=8행/호기, REHEARSAL §실측) 이상을 만들면 삭제 버튼은 활성인 채 항상 400 이
  // 난다. 상한을 넘는 동안은 아예 삭제를 막고 사유를 안내한다(자동 분할은 하지 않음 — 리뷰 권고).
  const overDeleteCap = itemSeqs.length > SERIALS_DELETE_MAX;
  const canDelete = writeEnabled && !busy && itemSeqs.length > 0 && !itemSeqsMismatch && !overDeleteCap;
  const deleteRepLabel = repLabel(deleteTargetRows.map((r) => r.ItemNo ?? String(r.ItemSeq)));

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
                {itemSeqsMismatch && (
                  <div className={styles.error}>
                    표시된 {createdRows.length}행 중 삭제 가능 대상은 {itemSeqs.length}건뿐입니다(ItemSeq 없는 행 존재) —
                    괴리가 있어 삭제를 막습니다. 데이터를 확인하세요.
                  </div>
                )}
                {!itemSeqsMismatch && overDeleteCap && (
                  <div className={styles.error}>
                    삭제 대상이 {itemSeqs.length}건입니다 — 한 번에 {SERIALS_DELETE_MAX}건까지만 삭제할 수 있습니다.
                    나눠서 삭제하세요.
                  </div>
                )}
                {!confirmDelete && (
                  <button className={styles.dangerBtn} disabled={!canDelete}
                    onClick={() => setConfirmDelete(true)}>호기 삭제</button>
                )}
                {confirmDelete && (
                  <span className={styles.confirmInline}>
                    정말 삭제? ({itemSeqs.length}건 — {deleteRepLabel})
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

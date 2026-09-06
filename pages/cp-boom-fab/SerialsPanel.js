// SerialsPanel — 3단계 위저드 ③: 호기 자동생성(EVDM_SPDProcItemAutoCreate*_WEB, action='serials'/'serialsDelete').
// 조회 SP(EVDM_SPDProcItemAutoCreateQuery_WEB) 응답 컬럼이 이 리뷰 범위(P2 API 계약)에 정본 열거되지
// 않아, 결과 표는 MasterPane.js(bom-hub-mgmt) 관행대로 동적 컬럼(첫 행 키)으로 렌더링한다 — 존재하지
// 않는 컬럼명을 하드코딩해 오표시하는 위험을 피한다. 삭제 대상 ItemSeq만 확정 계약(brief)이라 그 필드는
// 별도로 안전 파싱한다. 알려진 키만 한국어 라벨로 치환한다(디자인 리뷰 M-1).
import { useState } from 'react';
import styles from './CpBoomFab.module.css';
import TableWrap from './TableWrap';
import { isPreviewValid } from '../../lib/cpBoomFabPreview.mjs';
// NI-1(재리뷰) — 생성 상한(세트 행수에서 계산, 현재 7호기)을 삭제 상한(64건)에서 역산하는 판정을 순수
// 함수로 분리해 node --test 로 덮는다(cpBoomFabSerialsCap.test.mjs). 여기서는 그 결과만 소비한다.
import {
  SERIALS_DELETE_MAX, SERIALS_MAX_UNITS, ROWS_PER_UNIT, serialsUnitCount, isOverSerialsCreateCap,
} from '../../lib/cpBoomFabSerialsCap.mjs';

const SERIAL_RE = /^\d{4}$/;
const COL_LABEL = { ItemSeq: 'ItemSeq', ItemNo: '품번', ItemName: '품명', Serl: 'Serl', Sort: 'Sort', SerialNo: '호기', AssetSeq: '자산구분' };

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
  // NI-1(재리뷰) — from>to 역전 범위는 unitCount 가 0 이하가 되어 이 상한 계산에서 걸리지 않는다
  // (범위 순서 자체를 막는 검증은 N-2 로 별도 보류돼 있다 — 여기서는 상한 초과만 차단한다).
  const unitCount = serialsUnitCount(serialFrom, serialTo);
  const overCreateCap = isOverSerialsCreateCap(serialFrom, serialTo);
  // C-1a(리뷰, 가장 위험한 경우) — 미리보기 통과 후 From/To 를 바꿔도 previewOk 가 true 로 남으면
  // "지금" 입력이 아닌 옛 범위로 검증됐던 미리보기가 새 범위의 실쓰기를 승인해 버린다. seq(=현재
  // 세트)까지 포함해 서명을 대조하므로 세트가 삭제·재생성돼도(C-1b) 자동으로 무효가 된다.
  const previewOk = isPreviewValid(preview, 'serials', { seq: set?.setM?.Seq, serialFrom, serialTo });
  const previewFailed = !!preview && preview.ok === false;
  // M-1(재리뷰) — 미리보기를 통과했던 입력을 바꿔 서명이 낡아진 상태("한 번도 미리보기 안 함"과는
  // 달리, 등록이 재실행을 기다리는 중임을 알려야 한다).
  const previewStale = !!preview && preview.ok === true && !previewOk;
  // M-3(재리뷰) — dry-run 도 GATE_OFF 를 그대로 통과시키지 않는다(cpBoomFabWrite.mjs validateSeqEntry).
  // 게이트 OFF 상태에서 미리보기 버튼만 활성이면 누를 때마다 403 이 반복된다.
  const canPreview = !locked && writeEnabled && validRange && !!set?.setM && !busy && !overCreateCap;
  const canRegister = !locked && writeEnabled && previewOk && !busy && !overCreateCap;

  const done = Array.isArray(createdRows) && createdRows.length > 0;
  const status = done ? '등록됨' : '미등록';
  const statusClass = done ? styles.statusRegistered : styles.statusUnregistered;

  const cols = done ? Object.keys(createdRows[0]) : [];
  // I-8(디자인 리뷰) — 머리글 정렬을 값 정렬과 맞춘다(첫 행 값 typeof 로 판정 — td 규칙과 동일).
  const numCols = new Set(cols.filter((c) => typeof createdRows[0][c] === 'number'));
  // M-4new — 잉여 폭은 품명(ItemName) 열이 흡수. 동적 컬럼이라 있을 때만.
  const colClass = (c) => [numCols.has(c) ? styles.num : '', ['ItemNo', 'ItemSeq', 'SerialNo'].includes(c) ? styles.mono : ''].filter(Boolean).join(' ') || undefined;
  // I-5(리뷰) — 표는 createdRows 전체를 보여주지만 실제 삭제 대상은 ItemSeq 가 정수인 행뿐이다.
  // 필터가 일부를 떨어뜨리면(예: 서버가 부모행에 ItemSeq 를 안 실어 보내는 경우) 표시와 실제 삭제
  // 대상이 조용히 달라져 부분 삭제=고아 잔존으로 이어진다(REHEARSAL _TDAItemUnit 8행 고아 사고 계열).
  // 여기서는 그 괴리를 감지해 경고하고, 괴리가 있으면 삭제 자체를 막는다.
  const deleteTargetRows = done ? createdRows.filter((r) => Number.isInteger(r.ItemSeq)) : [];
  const itemSeqs = deleteTargetRows.map((r) => r.ItemSeq);
  const itemSeqsMismatch = done && itemSeqs.length !== createdRows.length;
  // I-3(리뷰) — 생성 상한(500행)과 삭제 상한(64건, validateSerialsDeletePayload)이 비대칭이다.
  // 상한을 넘는 동안은 아예 삭제를 막고 사유를 안내한다(자동 분할은 하지 않음 — 리뷰 권고).
  const overDeleteCap = itemSeqs.length > SERIALS_DELETE_MAX;
  const canDelete = writeEnabled && !busy && itemSeqs.length > 0 && !itemSeqsMismatch && !overDeleteCap;
  const deleteRepLabel = repLabel(deleteTargetRows.map((r) => r.ItemNo ?? String(r.ItemSeq)));

  const digitsOnly = (v) => v.replace(/\D/g, '').slice(0, 4);
  const showInitialHint = !locked && !!set?.setM && !validRange && !serialFrom && !serialTo;

  return (
    <div className={`${styles.stepPane} ${styles.stepPaneWide} ${locked ? styles.stepPaneLocked : ''}`}>
      <div className={styles.stepHeader}>
        <span className={styles.stepTitle}>
          <span className={styles.stepNumber}>3</span>
          호기 등록
          <span className={statusClass}>{status}</span>
        </span>
        <span className={styles.stepActions}>
          <button className={styles.toolBtn} disabled={!canPreview} onClick={() => onPreview(serialFrom, serialTo)}
            title={canPreview ? undefined : (locked ? '세트를 먼저 등록' : (!validRange ? '호기 4자리 From/To 입력' : (overCreateCap ? `최대 ${SERIALS_MAX_UNITS}호기` : '')))}>미리보기(dry-run)</button>
          <button className={styles.primaryBtn} disabled={!canRegister} onClick={() => onRegister(serialFrom, serialTo)}
            title={canRegister ? undefined : (!previewOk ? '미리보기(dry-run) 통과 후 활성화' : '')}>등록</button>
        </span>
      </div>
      <div className={styles.stepBody}>
        {locked && <div className={styles.empty}>세트를 먼저 등록하세요</div>}
        {!locked && (
          <>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>호기 From / To (4자리)</label>
              <div className={styles.inlineRow}>
                <input type="text" inputMode="numeric" maxLength={4} value={serialFrom} placeholder="0001"
                  onChange={(e) => setSerialFrom(digitsOnly(e.target.value))} />
                <span>~</span>
                <input type="text" inputMode="numeric" maxLength={4} value={serialTo} placeholder="0001"
                  onChange={(e) => setSerialTo(digitsOnly(e.target.value))} />
                {validRange && !overCreateCap && unitCount > 0 && (
                  <span className={styles.titleNote}>{unitCount}호기 × {ROWS_PER_UNIT}행 = {unitCount * ROWS_PER_UNIT}행 생성 예정</span>
                )}
              </div>
            </div>
            {showInitialHint && (
              // I-7(디자인 리뷰) — 초기 상태에도 다음 행동과 상한을 알려준다(초과한 뒤에만 뜨던 안내를 앞당김).
              <div className={styles.hint}>
                호기 번호 4자리를 From/To 에 입력하면 미리보기가 활성화됩니다. 한 번에 최대 {SERIALS_MAX_UNITS}호기
                (호기당 {ROWS_PER_UNIT}행 · 삭제 상한 {SERIALS_DELETE_MAX}건 기준 계산값).
              </div>
            )}
            {!validRange && (serialFrom || serialTo) && <div className={styles.error}>호기는 4자리 숫자로 입력하세요</div>}
            {validRange && overCreateCap && (
              // NI-1(재리뷰) — 삭제 상한(64건)을 넘는 등록을 애초에 막는다. 초과분은 이 화면 안에서 되돌릴
              // (부분 삭제) 방법이 없기 때문.
              <div className={styles.error}>
                {unitCount}호기 요청 — 한 번에 최대 {SERIALS_MAX_UNITS}호기(삭제 상한 {SERIALS_DELETE_MAX}건과 동일 기준)까지만
                등록할 수 있습니다. 범위를 좁혀 나눠서 등록하세요.
              </div>
            )}
            {previewFailed && (
              <div className={styles.error}>미리보기 실패: {preview.message ?? preview.error ?? preview.code}</div>
            )}
            {previewOk && (
              <div className={styles.previewOk}>미리보기 통과({(preview.rows ?? []).length}행) — 등록 가능</div>
            )}
            {previewStale && (
              <div className={styles.previewStale}>입력이 변경되었습니다 — 미리보기를 다시 실행하세요</div>
            )}

            {done && (
              <div className={styles.resultBlock}>
                <div className={styles.resultTitle}>
                  생성된 호기 품번({createdRows.length}행)
                  <span className={styles.titleNote}>(서버 등록 결과 · 이 세션 한정)</span>
                </div>
                {/* round5 I-3: 오류 문장은 .tableGroup(max-content) 밖에 — 안에 두면 그룹이 전폭으로 부풀어 삭제 버튼이 표에서 떨어진다. */}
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
                <div className={styles.tableGroup}>
                <TableWrap label="생성된 호기 표">
                  <table className={styles.grid}>
                    <thead><tr>{cols.map((c) => <th key={c} className={colClass(c)}>{COL_LABEL[c] ?? c}</th>)}</tr></thead>
                    <tbody>
                      {createdRows.map((r, i) => (
                        <tr key={r.ItemSeq ?? i}>
                          {cols.map((c) => {
                            const v = String(r[c] ?? '');
                            return <td key={c} className={colClass(c)} title={v}>{v}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
                <div className={styles.resultActions}>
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
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// SetPanel — 3단계 위저드 ②: 세트 등록(Evdm_TPDProcItemAutoSetM/D, action='setCreate'/'setDelete').
// stdMap(S01~S06 → 표준 ProcTypeSeq)은 GET /api/cp-boom-fab/std-map 이 이름으로 서버 해석해 준다
// (2026-09-05 사용자 지시 — 이전의 "표준 원장(jsonl) 붙여넣기"는 리허설 CLI 계보를 그대로 옮긴 것이라
// 운영자에게 친화적이지 않았다). 아래 parseStdLedger 는 그 옛 경로의 파서로, 화면에서는 더 쓰지 않는다.
import { useEffect, useState } from 'react';
import styles from './CpBoomFab.module.css';
import TableWrap from './TableWrap';
import { STD_KEYS_NEW, SET_ORDER } from '../../lib/cpBoomRules.mjs';
import { isPreviewValid } from '../../lib/cpBoomFabPreview.mjs';

/** I-5(리뷰) — 확인 문구에 쓸 "선두 3 + 외 n건" 대표 라벨. rows 가 3건 이하면 전부 나열한다. */
function repLabel(labels) {
  const list = (labels ?? []).filter(Boolean);
  if (list.length === 0) return '';
  if (list.length <= 3) return list.join(', ');
  return `${list.slice(0, 3).join(', ')} 외 ${list.length - 3}건`;
}

/** std 원장(jsonl) 텍스트 → stdMap({S01:real,...}). 실패 시 throw(호출자가 인라인 오류로 표시). */
export function parseStdLedger(text) {
  const lines = (text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) throw new Error('원장 텍스트가 비어 있습니다');
  let target = null;
  for (const line of lines) {
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue; // jsonl 각 줄 단위 파싱 — 관련 없는 줄(event:'open' 등)은 건너뛴다
    }
    if (obj && obj.event === 'save' && obj.stage === 'std_proctype' && Array.isArray(obj.rows)) {
      target = obj; // 여러 줄이 있으면 마지막(최신) 저장을 채택
    }
  }
  if (!target) throw new Error("std_proctype 저장 라인을 찾지 못했습니다(jsonl의 {event:'save', stage:'std_proctype', rows:[...]} 형식 확인)");
  const map = {};
  for (const row of target.rows) {
    if (typeof row?.temp !== 'string' || !Number.isInteger(row?.real)) {
      throw new Error(`행 형식 오류(temp/real 필요): ${JSON.stringify(row)}`);
    }
    map[row.temp] = row.real;
  }
  const missing = STD_KEYS_NEW.filter((k) => !Number.isInteger(map[k]) || map[k] <= 0);
  if (missing.length > 0) {
    throw new Error(`stdMap에 필요한 키가 없습니다(S01~S06): ${missing.join(', ')}`);
  }
  return map;
}

const SET_COLS = [
  { key: 'Sort', label: 'Sort', num: true },
  { key: 'ItemNo', label: '품번', mono: true },
  { key: 'ItemName', label: '품명' },
  { key: 'AssetSeq', label: '자산구분', num: true },
  { key: 'ProcTypeName', label: '공정유형' },
];
const cellClass = (c) => [c.num ? styles.num : '', c.mono ? styles.mono : ''].filter(Boolean).join(' ') || undefined;

export default function SetPanel({
  locked, modelSeq, boomCode, modelName, set, setLoading, setError,
  preview, onPreview, onRegister, onDelete,
  writeEnabled, busy,
}) {
  const [stdMap, setStdMap] = useState(null);
  const [stdNames, setStdNames] = useState(null);
  const [stdError, setStdError] = useState(null);
  const [stdLoading, setStdLoading] = useState(false);
  const [stdReload, setStdReload] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // [2026-09-05 사용자 지시] 원장(jsonl) 붙여넣기 → 서버 자동 조회. 표준 6유형 이름은 고정이므로
  // GET /std-map 이 _TPDProcType 에서 이름→ProcTypeSeq 를 읽어 준다. 쓰기 계약은 그대로(assertStdMap 이
  // 서버에서 다시 이름 정합을 본다). 패널이 열릴 때(locked 해제)와 "다시 조회" 클릭 시 재조회한다.
  useEffect(() => {
    if (locked) return undefined;
    let alive = true;
    setStdLoading(true); setStdError(null);
    fetch('/api/cp-boom-fab/std-map')
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        if (j.ok) { setStdMap(j.stdMap); setStdNames(j.names ?? null); }
        else { setStdMap(null); setStdNames(null); setStdError(j.error ?? j.code ?? '표준 공정유형 조회 실패'); }
      })
      .catch(() => { if (alive) { setStdMap(null); setStdNames(null); setStdError('표준 공정유형 조회 실패(네트워크)'); } })
      .finally(() => { if (alive) setStdLoading(false); });
    return () => { alive = false; };
  }, [locked, stdReload]);

  // C-1(리뷰) — index.js 가 보낸 payload({modelSeq, boomCode, modelName, stdMap})와 정확히 같은 형태로
  // "지금" 입력을 재구성해 previewKey 를 대조한다. stdMap 이 바뀌면 무효가 된다.
  const currentPayload = { modelSeq, boomCode, modelName, stdMap };
  const previewOk = isPreviewValid(preview, 'setCreate', currentPayload);
  const previewFailed = !!preview && preview.ok === false;
  // M-1(재리뷰) — 미리보기 통과 후 stdMap 이 바뀌면(모델 변경 없이도 가능) previewOk 만 조용히 false 가
  // 된다. "한 번도 미리보기 안 함"과 구분되는 안내가 필요하다.
  const previewStale = !!preview && preview.ok === true && !previewOk;
  const hasSet = !!set?.setM;
  // M-3(재리뷰) — dry-run 도 GATE_OFF 를 그대로 통과시키지 않는다(cpBoomFabWrite.mjs validateSeqEntry).
  // 게이트 OFF 상태에서 미리보기 버튼만 활성이면 누를 때마다 403 이 반복된다.
  const canPreview = !locked && writeEnabled && !!stdMap && !!modelSeq && !hasSet && !busy;
  const canRegister = !locked && writeEnabled && previewOk && !hasSet && !busy;

  const setRowCount = set?.rows?.length ?? 0;
  const status = hasSet ? (setRowCount === SET_ORDER.length ? '등록됨' : '부분') : '미등록';
  const statusClass = hasSet
    ? (setRowCount === SET_ORDER.length ? styles.statusRegistered : styles.statusPartial)
    : styles.statusUnregistered;

  return (
    <div className={`${styles.stepPane} ${locked ? styles.stepPaneLocked : ''}`}>
      <div className={styles.stepHeader}>
        <span className={styles.stepTitle}>
          <span className={styles.stepNumber}>2</span>
          세트 등록
          <span className={statusClass}>{status}</span>
        </span>
        <span className={styles.stepActions}>
          <button className={styles.toolBtn} disabled={!canPreview} onClick={() => onPreview(stdMap)}
            title={canPreview ? undefined : (hasSet ? '세트가 이미 있음' : (!stdMap ? '표준 공정유형 미조회' : (locked ? '품목을 먼저 등록' : '')))}>미리보기(dry-run)</button>
          <button className={styles.primaryBtn} disabled={!canRegister} onClick={() => onRegister(stdMap)}
            title={canRegister ? undefined : (hasSet ? '세트가 이미 있음' : (!previewOk ? '미리보기(dry-run) 통과 후 활성화' : ''))}>등록</button>
        </span>
      </div>
      <div className={styles.stepBody}>
        {locked && <div className={styles.empty}>품목을 먼저 등록하세요</div>}
        {!locked && (
          <>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>
                <span className={styles.inlineRow}>
                  표준 공정유형 (서버 자동 조회)
                  <button type="button" className={styles.toolBtn} disabled={stdLoading || busy}
                    onClick={() => setStdReload((n) => n + 1)}>
                    {stdLoading ? '조회 중…' : '다시 조회'}
                  </button>
                </span>
              </label>
              {stdError && <div className={styles.error}>{stdError}</div>}
              {stdMap && !stdError && (
                // M-3(디자인 리뷰) — 내부 키(ProcTypeSeq)는 title 로 내리고 본문은 "S01 제관" 형태.
                <div className={styles.stdMapPreview}>
                  {STD_KEYS_NEW.map((k) => (
                    <span key={k} className={styles.stdMapChip} title={`${stdNames?.[k] ?? ''} (ProcTypeSeq ${stdMap[k]})`}>
                      {k} {stdNames?.[k] ? stdNames[k].replace(/^CPT-BOOM\s*/, '') : stdMap[k]}
                    </span>
                  ))}
                </div>
              )}
              {!stdMap && !stdError && !stdLoading && <div className={styles.empty}>표준 공정유형 미조회</div>}
            </div>

            {!hasSet && !previewOk && !previewFailed && !previewStale && stdMap && (
              <div className={styles.hint}>미리보기(dry-run)를 통과해야 등록이 활성화됩니다. 세트 {SET_ORDER.length}행(기종 품번 1 + 공정품목 {SET_ORDER.length - 1})이 만들어집니다.</div>
            )}
            {previewFailed && (
              <div className={styles.error}>미리보기 실패: {preview.message ?? preview.error ?? preview.code}</div>
            )}
            {previewOk && !hasSet && <div className={styles.previewOk}>미리보기 통과 — 등록 가능</div>}
            {previewStale && !hasSet && (
              <div className={styles.previewStale}>입력이 변경되었습니다 — 미리보기를 다시 실행하세요</div>
            )}

            <div className={styles.resultTitle}>
              현재 세트{setLoading ? ' (조회 중…)' : ''}
              {hasSet && <span className={styles.titleNote}>(Seq {set.setM.Seq} · {setRowCount}행 · 서버 조회값)</span>}
            </div>
            {setError && <div className={styles.error}>{setError}</div>}
            {!setError && set && !hasSet && <div className={styles.empty}>등록된 세트가 없습니다</div>}
            {!setError && hasSet && (
              <>
                <div className={styles.tableGroup}>
                <TableWrap label="현재 세트 표">
                  <table className={styles.grid}>
                    <thead><tr>{SET_COLS.map((c) => <th key={c.key} className={cellClass(c)}>{c.label}</th>)}</tr></thead>
                    <tbody>
                      {(set.rows ?? []).map((r) => (
                        <tr key={r.Serl}>
                          {SET_COLS.map((c) => {
                            const v = String(r[c.key] ?? '');
                            return <td key={c.key} className={cellClass(c)} title={v}>{v}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
                <div className={styles.resultActions}>
                  {!confirmDelete && (
                    <button className={styles.dangerBtn} disabled={!writeEnabled || busy}
                      onClick={() => setConfirmDelete(true)}>세트 삭제</button>
                  )}
                  {confirmDelete && (
                    <span className={styles.confirmInline}>
                      정말 삭제? ({setRowCount}건 — {repLabel((set.rows ?? []).map((r) => r.ItemNo))})
                      <button className={styles.dangerBtn} disabled={busy}
                        onClick={() => { setConfirmDelete(false); onDelete(); }}>예</button>
                      <button className={styles.toolBtn} onClick={() => setConfirmDelete(false)}>취소</button>
                    </span>
                  )}
                </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

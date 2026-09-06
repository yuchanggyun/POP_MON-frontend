// ItemsPanel — 3단계 위저드 ①: 붐 9품목 등록(_SDAItemUploadCheck_WEB/…Save_WEB, action='items').
// 표(Sort·품번·품명·자산구분·표준유형키)는 서버와 동일한 순수 규칙(cpBoomRules.boomItems)을
// 클라이언트에서 그대로 계산해 보여준다(네트워크 없이 즉시 표시) — "미리보기(dry-run)" 버튼은 이 계산과는
// 별개로 실제 POST dryRun:true 호출로 서버 검증(게이트·중복 등)을 받는 것이며, 그 성공 후에만 "등록"이
// 활성화된다(브리프 Step2 "dry-run 선행 강제").
// [2026-09-05 디자인 리뷰 I-4/I-5] 등록 후에는 같은 품번을 두 표에 반복하지 않고, 계산 표에 ItemSeq 열을
// 덧붙여 "예정 vs 실제"를 한 표에서 대조한다. 표 제목에 출처(규칙 계산값/서버 등록 결과)를 명시한다.
// [round2 I-5new] ItemSeq 매칭 실패 행은 빈칸이 아니라 '—' 로 표시하고, 제목 건수(매칭/전체)와 원복 건수의
// 괴리를 명시한다(SerialsPanel 의 itemSeqsMismatch 방어와 대칭).
import { useState } from 'react';
import styles from './CpBoomFab.module.css';
import TableWrap from './TableWrap';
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
  { key: 'sort', label: 'Sort', num: true },
  { key: 'item_no', label: '품번', mono: true }, // §2.4 --ks-font-mono
  { key: 'item_name', label: '품명' },
  { key: 'asset_seq', label: '자산구분', num: true },
  { key: 'std_key', label: '표준유형키' },
];
const ITEMSEQ_COL = { key: 'ItemSeq', label: 'ItemSeq', num: true, mono: true };

function cellClass(c) {
  return [c.num ? styles.num : '', c.mono ? styles.mono : ''].filter(Boolean).join(' ') || undefined;
}

function safeBoomItems(boomCode, modelName, modelSeq) {
  if (!boomCode || !modelName || !modelSeq) return { ok: false, rows: [], error: null };
  try {
    return { ok: true, rows: boomItems(boomCode, modelName, modelSeq), error: null };
  } catch (e) {
    return { ok: false, rows: [], error: e?.message ?? String(e) };
  }
}

export default function ItemsPanel({
  locked, done, boomCode, modelName, modelSeq,
  preview, onPreview, onRegister, onRollback,
  registeredRows, writeEnabled, busy,
}) {
  const [confirmRollback, setConfirmRollback] = useState(false);
  const calc = safeBoomItems(boomCode, modelName, modelSeq);
  // C-1(리뷰) — canRegister 는 "미리보기를 한 번 통과했다"가 아니라 "지금 이 boomCode/modelName 에
  // 대해" 통과했는지를 봐야 한다. 이 화면에서 boomCode/modelName 은 기종 선택으로만 바뀌고 기종이
  // 바뀌면 패널이 통째로 리마운트되므로(index.js key) 실질 위험은 낮지만, 판정 로직 자체는
  // 다른 두 패널과 동일하게 입력 서명 대조로 통일한다.
  // ⚠ 여기 인자는 index.js 의 onPreviewItems 가 doWrite 로 보내는 payload 와 **정확히 같아야** 한다.
  //   서명이 한 키라도 어긋나면 dry-run 이 OK 여도 등록 버튼이 영구 비활성이 된다(실사고 2026-09-05:
  //   payload 에 modelSeq 를 추가하면서 이 대조를 안 고쳐 화면이 잠겼다).
  const previewOk = isPreviewValid(preview, 'items', { boomCode, modelName, modelSeq });
  const previewFailed = !!preview && preview.ok === false;
  // M-1(재리뷰)은 여기 적용하지 않는다 — 이 패널의 서명 입력({boomCode, modelName})은 오직 기종
  // 선택으로만 바뀌고, 기종이 바뀌면 index.js 가 preview 를 즉시 null 로 리셋한다. 즉 "미리보기
  // 통과 후 입력만 바뀌어 서명이 낡는" 경로 자체가 이 패널에는 없다(SetPanel의 stdMap, SerialsPanel의
  // From/To 처럼 모델 변경과 무관하게 바뀌는 필드가 없음). 재현 불가능한 상태에 대한 분기를 넣지 않는다.
  // M-3(재리뷰) — dry-run 도 GATE_OFF 를 그대로 통과시키지 않는다(cpBoomFabWrite.mjs validateSeqEntry
  // 가 dryRun 여부와 무관하게 게이트를 먼저 본다). 게이트 OFF 상태에서 미리보기 버튼만 활성이면
  // 누를 때마다 403 이 반복된다.
  const canPreview = !locked && writeEnabled && calc.ok && !done && !busy;
  const canRegister = !locked && writeEnabled && previewOk && !done && !busy;

  const status = done ? '등록됨' : '미등록';
  const statusClass = done ? styles.statusRegistered : styles.statusUnregistered;
  // M-2(재리뷰) — 확인 문구의 건수(rollbackTargets)와 라벨이 서로 다른 소스면 일부 행에 ItemSeq 가
  // 없을 때 어긋난다(I-5 가 지적한 괴리 유형). SerialsPanel의 deleteTargetRows 방식으로 통일한다.
  const rollbackTargetRows = (registeredRows ?? []).filter((r) => Number.isInteger(r.ItemSeq));
  const rollbackTargets = rollbackTargetRows.map((r) => r.ItemSeq);

  // 등록 결과(ItemSeq)를 품번으로 계산 행에 합친다 — 같은 품번을 두 표에 반복하지 않는다(I-5).
  const seqByItemNo = new Map((registeredRows ?? []).map((r) => [r.ItemNo, r.ItemSeq]));
  const hasSeqRows = done && seqByItemNo.size > 0;
  const merged = calc.rows.map((r) => ({ ...r, ItemSeq: seqByItemNo.get(r.item_no) }));
  const matched = merged.filter((r) => Number.isInteger(r.ItemSeq)).length;
  const mismatch = hasSeqRows && matched < merged.length;
  const cols = hasSeqRows ? [...PREVIEW_COLS, ITEMSEQ_COL] : PREVIEW_COLS;
  const rows = hasSeqRows
    ? merged.map((r) => ({ ...r, ItemSeq: Number.isInteger(r.ItemSeq) ? r.ItemSeq : '—' }))
    : calc.rows;

  let title;
  let titleNote;
  if (hasSeqRows) {
    title = `등록 품목 ${matched}/${rows.length}건`;
    titleNote = '(품번·품명은 규칙 계산값 · ItemSeq 는 서버 등록 결과)';
  } else if (done) {
    // M-5new — 뱃지 "등록됨"과 제목 "등록 예정"이 모순되지 않게, 복원 실패 상태를 제목에서 바로 말한다.
    title = `등록 품목 ${rows.length}건`;
    titleNote = '(ItemSeq 복원 실패 — 아래는 규칙 계산값)';
  } else {
    title = `등록 예정 품목 ${rows.length}건`;
    titleNote = '(규칙 계산값 · DB 조회 아님)';
  }

  return (
    <div className={`${styles.stepPane} ${locked ? styles.stepPaneLocked : ''}`}>
      <div className={styles.stepHeader}>
        <span className={styles.stepTitle}>
          <span className={styles.stepNumber}>1</span>
          품목 등록
          <span className={statusClass}>{status}</span>
        </span>
        <span className={styles.stepActions}>
          {/* §4.2⑤ disabledReason — 왜 못 누르는지를 title 로 말한다 */}
          <button className={styles.toolBtn} disabled={!canPreview} onClick={onPreview}
            title={canPreview ? undefined : (done ? '이미 등록됨' : (!writeEnabled ? '쓰기 게이트 닫힘' : (locked ? '기종을 먼저 선택' : '')))}>미리보기(dry-run)</button>
          <button className={styles.primaryBtn} disabled={!canRegister} onClick={onRegister}
            title={canRegister ? undefined : (done ? '이미 등록됨' : (!previewOk ? '미리보기(dry-run) 통과 후 활성화' : ''))}>등록</button>
        </span>
      </div>
      <div className={styles.stepBody}>
        {locked && <div className={styles.empty}>기종을 먼저 선택하세요</div>}
        {!locked && calc.error && <div className={styles.error}>{calc.error}</div>}
        {!locked && calc.ok && (
          <>
            <div className={styles.resultTitle}>
              {title}
              <span className={styles.titleNote}>{titleNote}</span>
            </div>
            {done && !hasSeqRows && (
              // I-6(리뷰) — 세트는 있는데 이 세션의 등록 결과 복원이 실패한 상태. 머리글만 남은 빈 표 대신 사유를 적는다.
              <div className={styles.hint}>이 세션에서 등록한 내역이 없습니다 — 세트가 존재하므로 품목은 이미 등록된 상태입니다(ItemSeq 복원 실패). 원복은 이 화면에서 할 수 없습니다.</div>
            )}
            {mismatch && (
              // I-5new(round5 I-3: 그룹 밖 — 긴 문장이 max-content 그룹을 전폭으로 부풀려 버튼이 표에서 떨어진다) — 표는 계산 9행, 원복 대상은 서버가 돌려준 ItemSeq 만. 괴리를 숨기지 않는다.
              <div className={styles.error}>
                계산 {rows.length}행 중 {matched}행만 서버 ItemSeq 와 매칭됐습니다(원복 대상 {rollbackTargets.length}건).
                나머지 {rows.length - matched}행('—')은 이 화면에서 원복할 수 없습니다 — 데이터를 확인하세요.
              </div>
            )}
            <div className={styles.tableGroup}>
            <TableWrap label="등록 품목 표">
              <table className={styles.grid}>
                <thead><tr>{cols.map((c) => <th key={c.key} className={cellClass(c)}>{c.label}</th>)}</tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.sort}>
                      {cols.map((c) => {
                        const v = String(r[c.key] ?? '');
                        return <td key={c.key} className={cellClass(c)} title={v}>{v}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            {done && hasSeqRows && (
              // round4 I-3: 파괴 버튼은 자기 표의 우측 끝에(.tableGroup) — 패널 전폭 우측 정렬이면 1400 에서 672px 이탈.
              <div className={styles.resultActions}>
                {!confirmRollback && (
                  // N-5(리뷰) — 대상이 0건이면 onRollback() 이 조기 return 으로 조용히 무시하기만 했다
                  // (SerialsPanel 은 이미 이 체크가 있어 비대칭이었다). 버튼 자체를 비활성화한다.
                  <button className={styles.dangerBtn} disabled={!writeEnabled || busy || rollbackTargets.length === 0}
                    onClick={() => setConfirmRollback(true)}>원복</button>
                )}
                {confirmRollback && (
                  <span className={styles.confirmInline}>
                    정말 삭제? ({rollbackTargets.length}건 — {repLabel(rollbackTargetRows.map((r) => r.ItemNo))})
                    <button className={styles.dangerBtn} disabled={busy}
                      onClick={() => { setConfirmRollback(false); onRollback(); }}>예</button>
                    <button className={styles.toolBtn} onClick={() => setConfirmRollback(false)}>취소</button>
                  </span>
                )}
              </div>
            )}
            </div>
          </>
        )}
        {!locked && !done && !previewOk && !previewFailed && (
          <div className={styles.hint}>미리보기(dry-run)로 서버 검증(게이트·중복)을 통과해야 등록이 활성화됩니다.</div>
        )}
        {previewFailed && (
          <div className={styles.error}>미리보기 실패: {preview.message ?? preview.error ?? preview.code}</div>
        )}
        {previewOk && !done && <div className={styles.previewOk}>미리보기 통과 — 등록 가능</div>}
      </div>
    </div>
  );
}

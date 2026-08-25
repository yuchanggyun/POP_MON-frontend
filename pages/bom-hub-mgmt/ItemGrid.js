// ItemGrid — SS2 공정품번(EVDM_SPDSpecOrderInfoItemQuery_WEB). U만 지원(itemSave — 신규행 UI 없음,
// 감사 확정). 편집 컬럼은 ACTION_SPECS.itemSave.fields 정본. 코멘트(DesignComment/RevisionComment)는
// 별개 체인(commentSave, 락 소스가 다른 테이블 EVDM_TPDBomPartInfo)이라 별도 편집 Map+저장 버튼으로 분리.
// EBOM 요약은 행별 버튼 → index.js가 EbomModal에 필요한 파라미터를 조립해 연다.
import styles from './BomHubMgmt.module.css';

const IDENTITY_COLS = [
  { key: 'SpecSerl', label: '순번' },
  { key: 'ItemNo', label: '품번' },
  { key: 'OrderInfoSeq', label: '수주정보순번' },
];

const EDIT_COLS = [
  { key: 'Qty', label: '수량', type: 'num' },
  { key: 'Remark', label: '비고', type: 'str', max: 1000 },
  { key: 'DesignCheck', label: '설계검토', type: 'str', max: 2 },
  { key: 'ChangeCheck', label: '변경검토', type: 'str', max: 2 },
  { key: 'PuCheck', label: '구매검토', type: 'str', max: 2 },
  { key: 'ProdCheck', label: '생산검토', type: 'str', max: 2 },
  { key: 'ReleaseYn', label: '출도여부', type: 'flag' },
  { key: 'ReleaseDate', label: '출도일자', type: 'str', max: 10 },
  { key: 'ProcSeq', label: '공정순번', type: 'int' },
  { key: 'WHSeq', label: '창고순번', type: 'int' },
];

function CellInput({ col, value, onChange, dirty }) {
  if (col.type === 'flag') {
    const cur = value === '1' || value === 1 || value === true;
    return (
      <td className={dirty ? styles.cellDirty : ''} style={{ textAlign: 'center' }}>
        <input type="checkbox" checked={cur} onClick={(e) => e.stopPropagation()}
          onChange={(e) => onChange(e.target.checked ? '1' : '0')} />
      </td>
    );
  }
  const inputType = col.type === 'int' || col.type === 'num' ? 'number' : 'text';
  return (
    <td className={`${styles.cellEdit} ${dirty ? styles.cellDirty : ''}`}>
      <input type={inputType} step={col.type === 'num' ? 'any' : undefined}
        maxLength={col.max} value={value ?? ''} onClick={(e) => e.stopPropagation()}
        onChange={(e) => onChange(e.target.value)} />
    </td>
  );
}

export default function ItemGrid({
  rows, edits, onEdit, commentEdits, onCommentEdit, editable, busy,
  dirtyCount, onSave, commentDirtyCount, onCommentSave, onEbom, loading, error,
}) {
  if (loading) return <div className={styles.loading}><span className={styles.spinner} />공정품번 조회 중…</div>;

  return (
    <div className={styles.pane}>
      <div className={styles.paneTitle}>
        <span className={styles.paneTitleText}>
          공정품번
          {rows && <span className={styles.paneCount}>({rows.length})</span>}
        </span>
        <span className={styles.paneTitleActions}>
          {dirtyCount > 0 && <span className={styles.dirtyBadge}>{dirtyCount}건 변경</span>}
          {commentDirtyCount > 0 && <span className={styles.dirtyBadge}>코멘트 {commentDirtyCount}건</span>}
          <button className={styles.primaryBtn} disabled={!editable || busy || dirtyCount === 0} onClick={onSave}>저장</button>
          <button className={styles.toolBtn} disabled={!editable || busy || commentDirtyCount === 0} onClick={onCommentSave}>코멘트 저장</button>
        </span>
      </div>
      <div className={styles.paneBody}>
        {error && <div className={styles.error}>{error}</div>}
        {!error && !rows && <div className={styles.empty}>수주정보를 선택하세요</div>}
        {!error && rows && rows.length === 0 && <div className={styles.empty}>공정품번이 없습니다</div>}
        {!error && rows && rows.length > 0 && (
          <table className={styles.grid}>
            <thead>
              <tr>
                {IDENTITY_COLS.map((c) => <th key={c.key}>{c.label}</th>)}
                {EDIT_COLS.map((c) => <th key={c.key}>{c.label}</th>)}
                <th>설계코멘트</th>
                <th>변경코멘트</th>
                <th>EBOM</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const patch = edits.get(r.SpecSerl);
                const cpatch = commentEdits.get(r.ItemNo);
                return (
                  <tr key={r.SpecSerl}>
                    {IDENTITY_COLS.map((c) => (
                      <td key={c.key} className={typeof r[c.key] === 'number' ? styles.num : undefined}>
                        {String(r[c.key] ?? '')}
                      </td>
                    ))}
                    {EDIT_COLS.map((c) => {
                      if (!editable) {
                        // Qty=0은 빈칸 표시 — 원본 화면 표시 관행 유지(2026-08-25, SP는 이제 원값을
                        // 반환하므로 표시 가공을 UI로 옮김. 편집 모드(CellInput)는 실값 0 그대로 노출).
                        const isBlankZeroQty = c.key === 'Qty' && (r[c.key] === 0 || r[c.key] === null || r[c.key] === undefined);
                        const display = c.type === 'flag' ? (String(r[c.key]).trim() === '1' ? '●' : '○')
                          : isBlankZeroQty ? '' : String(r[c.key] ?? '');
                        return <td key={c.key} className={c.type === 'num' || c.type === 'int' ? styles.num : undefined}>{display}</td>;
                      }
                      const cur = patch && Object.prototype.hasOwnProperty.call(patch, c.key) ? patch[c.key] : r[c.key];
                      const dirty = !!(patch && Object.prototype.hasOwnProperty.call(patch, c.key));
                      return <CellInput key={c.key} col={c} value={cur} dirty={dirty}
                        onChange={(v) => onEdit(r.SpecSerl, { [c.key]: v })} />;
                    })}
                    <td className={`${styles.cellEdit} ${cpatch?.DesignComment !== undefined ? styles.cellDirty : ''}`}>
                      <textarea disabled={!editable} value={cpatch?.DesignComment ?? r.DesignComment ?? ''}
                        onChange={(e) => onCommentEdit(r.ItemNo, { DesignComment: e.target.value })} />
                    </td>
                    <td className={`${styles.cellEdit} ${cpatch?.RevisionComment !== undefined ? styles.cellDirty : ''}`}>
                      <textarea disabled={!editable} value={cpatch?.RevisionComment ?? r.RevisionComment ?? ''}
                        onChange={(e) => onCommentEdit(r.ItemNo, { RevisionComment: e.target.value })} />
                    </td>
                    <td><button className={styles.toolBtn} onClick={() => onEbom(r)}>EBOM 요약</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

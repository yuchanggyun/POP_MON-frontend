// OrderInfoGrid — SS1 수주정보(EVDM_SPDSpecOrderInfoQuery_WEB). 신규행 추가(A)/셀 편집(U)/체크삭제(D).
// 편집 컬럼은 bomHubMgmtWrite.mjs ACTION_SPECS.orderInfoSave.fields(정본, 2026-08-03 확정)와 동일 —
// 필드명을 SP 원문에서 재추측하지 않고 쓰기 계약에 실제 등재된 필드만 편집 위젯으로 노출한다.
// dirty 셀 표시(cellDirty)는 bom-hub-mrp/ItemGrid.js:18 패턴(편집값 있으면 노란 배경).
import styles from './BomHubMgmt.module.css';

// key: BizUnit/SpecSeq는 조회 컨텍스트에서 주입(index.js)되므로 편집 컬럼에서 제외.
const COLS = [
  { key: 'OrderInfoSeq', label: '수주정보순번', type: 'int', readOnly: true },
  { key: 'ModelSeq', label: '모델순번', type: 'int' },
  { key: 'SerialNo', label: '호기(SerialNo)', type: 'str', max: 60 },
  { key: 'SpecDate', label: '사양일자', type: 'str', max: 10 },
  { key: 'TargetDvDate', label: '목표납기', type: 'str', max: 10 },
  { key: 'DvDate', label: '출하일자', type: 'str', max: 10 },
  { key: 'Qty', label: '수량', type: 'num' },
  { key: 'Certi1', label: '인증1', type: 'str', max: 100 },
  { key: 'Certi2', label: '인증2', type: 'str', max: 100 },
  { key: 'Certi3', label: '인증3', type: 'str', max: 100 },
  { key: 'Chassis', label: '샤시', type: 'str', max: 100 },
  { key: 'Color1', label: '색상1', type: 'str', max: 300 },
  { key: 'Color2', label: '색상2', type: 'str', max: 300 },
  { key: 'Color3', label: '색상3', type: 'str', max: 300 },
  { key: 'Remark', label: '비고', type: 'str', max: 300 },
  { key: 'DVStatus', label: '진행상태', type: 'str', max: 20 },
  { key: 'IsCfm', label: '확정', type: 'flag' },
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

export default function OrderInfoGrid({
  rows, addedRows, edits, checks, onEdit, onEditAdded, onToggleCheck, onRemoveAdded, onAddRow,
  activeKey, onRowClick, editable, busy, dirtyCount, onSave, loading, error,
}) {
  if (loading) return <div className={styles.loading}><span className={styles.spinner} />수주정보 조회 중…</div>;

  return (
    <div className={styles.pane}>
      <div className={styles.paneTitle}>
        <span className={styles.paneTitleText}>
          수주정보
          {rows && <span className={styles.paneCount}>({rows.length}{addedRows.length ? `+${addedRows.length}` : ''})</span>}
        </span>
        <span className={styles.paneTitleActions}>
          {dirtyCount > 0 && <span className={styles.dirtyBadge}>{dirtyCount}건 변경</span>}
          <button className={styles.toolBtn} disabled={!editable || !rows || busy} onClick={onAddRow}>행추가</button>
          <button className={styles.primaryBtn} disabled={!editable || busy || dirtyCount === 0} onClick={onSave}>저장</button>
        </span>
      </div>
      <div className={styles.paneBody}>
        {error && <div className={styles.error}>{error}</div>}
        {!error && !rows && <div className={styles.empty}>마스터에서 사양을 선택하세요</div>}
        {!error && rows && rows.length === 0 && addedRows.length === 0 && <div className={styles.empty}>수주정보가 없습니다</div>}
        {!error && rows && (rows.length > 0 || addedRows.length > 0) && (
          <table className={styles.grid}>
            <thead>
              <tr>
                <th title="삭제 대상 선택">✔</th>
                {COLS.map((c) => <th key={c.key}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const patch = edits.get(r.OrderInfoSeq);
                const checked = checks.has(r.OrderInfoSeq);
                return (
                  <tr key={r.OrderInfoSeq}
                    className={`${styles.rowClickable} ${activeKey === r.OrderInfoSeq ? styles.rowActive : ''}`}
                    onClick={() => onRowClick(r)}>
                    <td style={{ textAlign: 'center' }}>
                      <input type="checkbox" checked={checked} disabled={!editable}
                        onClick={(e) => e.stopPropagation()} onChange={() => onToggleCheck(r.OrderInfoSeq)} />
                    </td>
                    {COLS.map((c) => {
                      if (c.readOnly) return <td key={c.key} className={styles.num}>{r[c.key]}</td>;
                      const cur = patch && Object.prototype.hasOwnProperty.call(patch, c.key) ? patch[c.key] : r[c.key];
                      const dirty = !!(patch && Object.prototype.hasOwnProperty.call(patch, c.key));
                      if (!editable || checked) return <td key={c.key}>{c.type === 'flag' ? (String(r[c.key]).trim() === '1' ? '●' : '○') : String(r[c.key] ?? '')}</td>;
                      return <CellInput key={c.key} col={c} value={cur} dirty={dirty}
                        onChange={(v) => onEdit(r.OrderInfoSeq, { [c.key]: v })} />;
                    })}
                  </tr>
                );
              })}
              {addedRows.map((r) => (
                <tr key={r._tmpId} className={styles.rowAdded}>
                  <td style={{ textAlign: 'center' }}>
                    <button className={styles.toolBtn} onClick={() => onRemoveAdded(r._tmpId)}>취소</button>
                  </td>
                  {COLS.map((c) => {
                    if (c.key === 'OrderInfoSeq') return <td key={c.key}>(신규)</td>;
                    return <CellInput key={c.key} col={c} value={r[c.key]} dirty={r[c.key] !== undefined && r[c.key] !== ''}
                      onChange={(v) => onEditAdded(r._tmpId, { [c.key]: v })} />;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export { COLS as ORDER_INFO_COLS };

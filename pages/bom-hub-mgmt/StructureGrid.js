// StructureGrid — SS1 사양구조(EVDM_SPDSpecStructureQuery). 조회 전용 열람 + 체크삭제(D)만 지원
// (structureDelete 체인은 allowedTags=['D'] — 편집/추가 없음, bomHubMgmtWrite.mjs 정본).
// 삭제는 비가역이라 window.confirm 2단 확인 관행(bom-hub-mrp/index.js onMrpDelete 패턴).
import styles from './BomHubMgmt.module.css';

const COLS = [
  { key: 'SpecSerl', label: '순번' },
  { key: 'SpecGroupSerl', label: '그룹순번' },
  { key: 'SpecGroupName', label: '그룹명' },
  { key: 'ControlNo', label: '관리번호' },
  { key: 'ManageCode', label: '관리코드' },
  { key: 'ManageCodeName', label: '관리코드명' },
  { key: 'SpecDetailName', label: '상세명' },
  { key: 'ProcSeq', label: '공정순번' },
];

export default function StructureGrid({ rows, checks, onToggleCheck, editable, busy, onDelete, loading, error }) {
  if (loading) return <div className={styles.loading}><span className={styles.spinner} />사양구조 조회 중…</div>;

  return (
    <div className={styles.pane}>
      <div className={styles.paneTitle}>
        <span className={styles.paneTitleText}>
          사양구조
          {rows && <span className={styles.paneCount}>({rows.length})</span>}
        </span>
        <span className={styles.paneTitleActions}>
          {checks.size > 0 && <span className={styles.dirtyBadge}>{checks.size}건 선택</span>}
          <button className={styles.dangerBtn} disabled={!editable || busy || checks.size === 0} onClick={onDelete}>
            사양구조 삭제
          </button>
        </span>
      </div>
      <div className={styles.paneBody}>
        {error && <div className={styles.error}>{error}</div>}
        {!error && !rows && <div className={styles.empty}>마스터에서 사양을 선택하세요</div>}
        {!error && rows && rows.length === 0 && <div className={styles.empty}>사양구조가 없습니다</div>}
        {!error && rows && rows.length > 0 && (
          <table className={styles.grid}>
            <thead>
              <tr>
                <th title="삭제 대상 선택">✔</th>
                {COLS.map((c) => <th key={c.key}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.SpecSerl}>
                  <td style={{ textAlign: 'center' }}>
                    <input type="checkbox" checked={checks.has(r.SpecSerl)} disabled={!editable}
                      onChange={() => onToggleCheck(r.SpecSerl)} />
                  </td>
                  {COLS.map((c) => (
                    <td key={c.key} className={typeof r[c.key] === 'number' ? styles.num : undefined}>
                      {String(r[c.key] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

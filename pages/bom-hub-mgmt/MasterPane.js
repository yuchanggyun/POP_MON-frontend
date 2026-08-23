// MasterPane — 마스터(사양구조) 목록. BizUnit 입력 → [조회] → 목록 클릭 시 하위(SS1) 로드.
// 응답 SP(Evdm_SPDSpecMQuery_WEB) 출력 컬럼은 정본 manifest에 열거되지 않아 동적 컬럼(첫 행 키)으로
// 렌더링한다 — 존재하지 않는 컬럼명을 하드코딩해 오표시하는 위험을 피한다(다른 그리드는 ACTION_SPECS로
// 확정된 필드만 편집 대상으로 삼으므로 안전).
import styles from './BomHubMgmt.module.css';

export default function MasterPane({ bizUnit, onBizUnit, onSearch, specs, loading, error, selectedSpec, onSelect }) {
  const cols = specs && specs.length > 0 ? Object.keys(specs[0]) : [];

  const submit = (e) => { e.preventDefault(); onSearch(); };

  return (
    <div className={styles.masterPane}>
      <div className={styles.pane}>
        <div className={styles.paneTitle}>마스터(사양구조)</div>
        <form className={styles.filterBar} onSubmit={submit}>
          <label>사업부문(BizUnit)</label>
          <input type="number" min="1" value={bizUnit}
            onChange={(e) => onBizUnit(e.target.value === '' ? '' : Number(e.target.value))} />
          <button type="submit" className={styles.toolBtn} disabled={!bizUnit || loading}>조회</button>
        </form>
        <div className={styles.paneBody}>
          {loading && <div className={styles.loading}><span className={styles.spinner} />조회 중…</div>}
          {error && <div className={styles.error}>{error}</div>}
          {!loading && !error && specs === null && <div className={styles.empty}>BizUnit 입력 후 조회하세요</div>}
          {!loading && !error && specs && specs.length === 0 && <div className={styles.empty}>사양구조가 없습니다</div>}
          {!loading && !error && specs && specs.length > 0 && (
            <table className={styles.grid}>
              <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {specs.map((r, i) => (
                  <tr key={r.SpecSeq ?? i}
                    className={`${styles.rowClickable} ${selectedSpec?.SpecSeq === r.SpecSeq ? styles.rowActive : ''}`}
                    onClick={() => onSelect(r)}>
                    {cols.map((c) => (
                      <td key={c} className={typeof r[c] === 'number' ? styles.num : undefined}>
                        {String(r[c] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

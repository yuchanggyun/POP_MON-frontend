// ModelPane — 붐 기종 드롭다운(GET /api/cp-boom-fab/models) + 승계원(?model= 응답 template.ItemNo) 표시.
// 스펙 §4.2 "승계원 품번을 미리보기에 기록" 이행(최종리뷰 §A 미이행 항목, 브리프 Step3).
import styles from './CpBoomFab.module.css';

export default function ModelPane({
  models, loading, error, model, onSelect, modelName, boomCode, template, templateLoading,
}) {
  const onChange = (e) => {
    const seq = e.target.value === '' ? null : Number(e.target.value);
    const found = seq === null ? null : (models.find((m) => m.MinorSeq === seq) ?? null);
    onSelect(found);
  };

  return (
    <div className={styles.pane}>
      <div className={styles.paneTitle}>
        <span className={styles.paneTitleText}>기종 선택</span>
        {loading && <span className={styles.loadingInline}><span className={styles.spinner} />기종 목록 조회 중…</span>}
      </div>
      <div className={styles.paneBody}>
        <div className={styles.filterBar} style={{ padding: 0, border: 'none', background: 'transparent' }}>
          <label>붐 기종(대분류 2001, -BOOM)</label>
          <select value={model?.MinorSeq ?? ''} onChange={onChange} disabled={loading}>
            <option value="">선택하세요</option>
            {models.map((m) => (
              <option key={m.MinorSeq} value={m.MinorSeq}>{m.MinorName}</option>
            ))}
          </select>
        </div>
        {error && <div className={styles.error}>{error}</div>}
        {!error && models.length === 0 && !loading && (
          <div className={styles.empty}>등록된 붐 기종이 없습니다</div>
        )}
        {model && (
          <div className={styles.modelInfo}>
            <div><span className={styles.infoLabel}>붐 기종코드</span><span className={styles.infoValue}>{boomCode}</span></div>
            <div><span className={styles.infoLabel}>완제품 기종명</span><span className={styles.infoValue}>{modelName}</span></div>
            <div>
              <span className={styles.infoLabel}>승계원</span>
              <span className={styles.infoValue}>
                {templateLoading ? '조회 중…' : (template?.ItemNo ?? '없음')}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

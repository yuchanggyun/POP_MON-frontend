// ModelPane — 붐 기종 드롭다운(GET /api/cp-boom-fab/models) + 승계원(?model= 응답 template.ItemNo) 표시.
// 스펙 §4.2 "승계원 품번을 미리보기에 기록" 이행(최종리뷰 §A 미이행 항목, 브리프 Step3).
// [2026-09-05 디자인 리뷰 M-6] 드롭다운 선택값(=붐 기종코드)과 항상 같은 "붐 기종코드" 행은 뺐다 —
// 기종 문자열이 상단에 네 번 반복됐다. 파생 관계는 라벨로 표현한다.
import styles from './CpBoomFab.module.css';

export default function ModelPane({
  models, loading, error, model, onSelect, modelName, template, templateLoading, templateError,
  busy,
}) {
  const onChange = (e) => {
    const seq = e.target.value === '' ? null : Number(e.target.value);
    const found = seq === null ? null : (models.find((m) => m.MinorSeq === seq) ?? null);
    onSelect(found);
  };

  // I-4(리뷰) — 조회 실패(templateError)를 "없음"과 구분해 보여준다. M-2 — 부재값("없음")은 실제 값과 시각적으로 구분.
  const templateClass = templateError ? styles.infoValueError : (template?.ItemNo ? styles.infoValue : styles.infoValueEmpty);

  return (
    <div className={styles.pane}>
      <div className={styles.paneTitle}>
        <span className={styles.paneTitleText}>기종 선택</span>
        {loading && <span className={styles.loadingInline}><span className={styles.spinner} />기종 목록 조회 중…</span>}
      </div>
      <div className={styles.paneBody}>
        <div className={styles.modelSelectRow}>
          <label>붐 기종(대분류 2001, -BOOM)</label>
          {/* C-2(리뷰) ② — 쓰기(dry-run/등록/삭제) 응답을 기다리는 동안 기종을 바꾸면, 그 응답이
              도착했을 때 이전 기종의 결과·세트가 화면에 이미 전환된 새 기종 위에 표시될 수 있었다.
              index.js 의 modelRef 대조(①)가 응답 오적용은 막지만, 애초에 진행 중 전환 자체를
              막는 편이 더 단순하고 확실하다. */}
          <select value={model?.MinorSeq ?? ''} onChange={onChange} disabled={loading || busy}>
            <option value="">선택하세요</option>
            {models.map((m) => (
              <option key={m.MinorSeq} value={m.MinorSeq}>{m.MinorName}</option>
            ))}
          </select>
          {model && (
            <span className={styles.modelInfo}>
              <span>
                <span className={styles.infoLabel}>완제품 기종명(-BOOM 제외)</span>
                <span className={styles.infoValue}>{modelName}</span>
              </span>
              <span>
                <span className={styles.infoLabel}>승계원</span>
                <span className={templateClass}>
                  {templateLoading ? '조회 중…' : (templateError ?? (template?.ItemNo ?? '없음'))}
                </span>
              </span>
            </span>
          )}
        </div>
        {error && <div className={styles.error}>{error}</div>}
        {!error && models.length === 0 && !loading && (
          <div className={styles.empty}>등록된 붐 기종이 없습니다</div>
        )}
      </div>
    </div>
  );
}

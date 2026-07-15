import styles from './SlPartsAuto.module.css';

export default function Filters({ months, onMonthsChange, onQuery, loading }) {
  return (
    <div className={styles.filters}>
      <label htmlFor="months">조회 기간</label>
      <select
        id="months"
        value={months}
        onChange={(e) => onMonthsChange(Number(e.target.value))}
        disabled={loading}
      >
        <option value={3}>최근 3개월</option>
        <option value={6}>최근 6개월</option>
        <option value={12}>최근 12개월</option>
        <option value={24}>최근 24개월</option>
      </select>
      <button type="button" onClick={onQuery} disabled={loading}>
        {loading ? '조회 중…' : '조회'}
      </button>
    </div>
  );
}
